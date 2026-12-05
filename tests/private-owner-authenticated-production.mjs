// Manual production acceptance using existing authorized accounts only.
// No routes mocked, no admin keys, no credentials or private content logged.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin='https://www.pipsepaisa.com';
const api='https://pipsepaisa-api.vercel.app/api/private-chart';
const owner={email:process.env.PSP_OWNER_EMAIL,password:process.env.PSP_OWNER_PASSWORD};
const other={email:process.env.PSP_OTHER_EMAIL,password:process.env.PSP_OTHER_PASSWORD};
const writes=process.env.PSP_ALLOW_DRAWING_WRITE==='true';
assert.ok(owner.email&&owner.password&&other.email&&other.password,'Configure both approved accounts in the protected environment');
assert.notEqual(owner.email.trim().toLowerCase(),other.email.trim().toLowerCase(),'Distinct owner and non-owner accounts required');
const browser=await chromium.launch({headless:true});
let stage='startup';
const frameTitle='iframe[title="Private PipSePaisa Advanced Charts"]';
async function signIn(page,account){
  await page.goto(origin+'/sign-in/',{waitUntil:'domcontentloaded'});
  assert.equal(new URL(page.url()).origin,origin,'Unexpected login origin');
  const email=page.locator('#landingLoginEmail');
  if(!await email.isVisible())await page.locator('#mainLoginButton').click();
  await email.fill(account.email);
  await page.locator('#landingLoginPassword').fill(account.password);
  const auth=page.waitForResponse(r=>r.url().startsWith('https://etfolhinohgmskbfjoyh.supabase.co/auth/v1/token')&&r.request().method()==='POST',{timeout:30000});
  await page.locator('#landingLoginBtn').click();
  assert.ok((await auth).ok(),'Real password authentication failed; do not bypass MFA or account restrictions');
  await page.waitForURL(u=>u.pathname!=='/sign-in/'&&u.pathname!=='/sign-in',{timeout:30000});
  await page.goto(origin+'/advancedcharts/',{waitUntil:'domcontentloaded'});
}
async function ownerFrame(page){
  const el=page.locator(frameTitle);
  await el.waitFor({timeout:45000});
  assert.equal(await el.getAttribute('sandbox'),'allow-scripts allow-popups');
  const frame=page.frameLocator(frameTitle);
  await frame.locator('#chart canvas').first().waitFor({timeout:45000});
  assert.equal(await frame.locator('#chart a[href*="tradingview.com"],#chart #tv-attr-logo').count(),0);
  assert.ok(await frame.locator('.foot a[href="https://www.tradingview.com/"]').isVisible(),'Footer attribution missing');
  assert.match(await frame.locator('.foot').innerText(),/Lightweight Charts/);
  return frame;
}
async function bitcoin(frame){
  if(await frame.locator('#symbol').inputValue()!=='BTCUSD')await frame.locator('#symbol').selectOption('BTCUSD');
  await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:60000});
  await frame.locator('#price').filter({hasText:/[0-9]/}).waitFor({timeout:45000});
  await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});
}
async function ids(frame){return frame.locator('#draw-select option').evaluateAll(els=>els.map(e=>e.value).filter(Boolean));}
try{
  stage='guest production denial';
  const guest=await browser.newPage();
  await guest.goto(origin+'/advancedcharts/');
  await guest.locator('#access-state').filter({hasText:/Sign in required/}).waitFor();
  assert.equal(await guest.locator(frameTitle).count(),0);
  await guest.close();
  stage='non-owner real sign-in and server denial';
  const denied=await browser.newPage();
  const rejection=denied.waitForResponse(r=>r.url()===api&&r.request().method()==='POST'&&r.status()===403,{timeout:90000});
  await signIn(denied,other);await rejection;
  await denied.locator('#access-state').filter({hasText:/Access denied/}).waitFor();
  assert.equal(await denied.locator(frameTitle).count(),0);
  await denied.close();
  console.log('PASS guest and authenticated non-owner denied');
  stage='owner desktop and mobile real sign-in';
  const desktop=await browser.newPage({viewport:{width:1440,height:900}});
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await signIn(desktop,owner);await signIn(mobile,owner);
  let d=await ownerFrame(desktop),m=await ownerFrame(mobile);
  await bitcoin(d);await bitcoin(m);
  console.log('PASS real owner desktop and mobile chart, sandbox, history and attribution');
  if(!writes){console.log('READ ONLY: drawing persistence NOT accepted');process.exitCode=2;}
  else {
    // Use an explicitly approved empty BTCUSD drawing book. Never overwrite existing drawings.
    stage='empty drawing book precondition';
    assert.deepEqual(await ids(d),[],'BTCUSD contains drawings: use an approved empty book before running');
    assert.deepEqual(await ids(m),[],'Mobile drawing book is not empty');
    let testId;
    try{
      stage='create and persist one drawing';
      await d.locator('[data-drawing="horizontal"]').click();
      await d.locator('#chart').click({position:{x:140,y:100}});
      await d.locator('#draw-select option').nth(1).waitFor({state:'attached'});
      const created=await ids(d);assert.equal(created.length,1);testId=created[0];
      await d.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});
      stage='desktop reload and mobile restore';
      await desktop.reload();d=await ownerFrame(desktop);await bitcoin(d);
      assert.deepEqual(await ids(d),[testId]);
      await mobile.reload();m=await ownerFrame(mobile);await bitcoin(m);
      assert.deepEqual(await ids(m),[testId]);
      console.log('PASS actual drawing create, save, desktop reload and mobile restore');
    }finally{
      // Remove exactly our drawing and refuse cleanup if another drawing appeared.
      if(testId){
        stage='cleanup and verify';
        await desktop.reload();d=await ownerFrame(desktop);await bitcoin(d);
        assert.deepEqual(await ids(d),[testId],'Concurrent edits detected; do not delete any drawings');
        await d.locator('#draw-select').selectOption(testId);
        await d.locator('#draw-delete').click();
        await d.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});
        await desktop.reload();d=await ownerFrame(desktop);await bitcoin(d);
        assert.deepEqual(await ids(d),[]);
        console.log('PASS test drawing removed and empty book restored');
      }
    }
  }
}catch{
  // Playwright exception output can contain login form values; report only a fixed stage.
  console.error('FAIL production acceptance stage: '+stage);
  process.exitCode=1;
}finally{await browser.close();}
