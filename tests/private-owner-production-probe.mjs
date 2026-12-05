import assert from 'node:assert/strict';
const origin='https://www.pipsepaisa.com',api='https://pipsepaisa-api.vercel.app/api/private-chart';
const opts={cache:'no-store',signal:AbortSignal.timeout(30000)};
for(const [method,headers,body,expected] of [['GET',{},undefined,405],['POST',{'Content-Type':'application/json'},'{"mode":"workspace"}',401],['POST',{'Content-Type':'application/json',Authorization:'Bearer invalid.jwt.token'},'{"mode":"workspace"}',403]]){
 const r=await fetch(api,{...opts,method,headers,...(body?{body}:{})});assert.equal(r.status,expected);assert.match(r.headers.get('cache-control')||'',/no-store/);const json=await r.json();assert.equal(json.html,undefined);
}
const shell=await fetch(origin+'/advancedcharts/',opts);assert.ok(shell.ok);const h=await shell.text();assert.match(h,/owner-workspace/);assert.doesNotMatch(h,/<iframe|biquote\.io/i);
const old=await fetch(origin+'/advanced-chart-preview/',opts);assert.ok(old.ok);const s=await old.text();assert.match(s,/url=\/advancedcharts\//);assert.doesNotMatch(s,/<script|<iframe/i);
const homepage=await fetch(origin+'/',opts);assert.ok(homepage.ok);assert.match(await homepage.text(),/PipSePaisa/i);
console.log('PASS live production secure shell, old route redirect, actual unauthenticated/invalid-token Vercel denial and public homepage');
