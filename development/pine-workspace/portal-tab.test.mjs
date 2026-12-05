import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['portal-tab.mjs'],bundle:true,write:false,format:'iife',globalName:'PSPTab'});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 await page.setContent('<div id="sidebar"><div class="menu-item" data-page="charts">Live Charts</div></div><div id="page-charts" class="page active"><iframe title="Original chart"></iframe></div>');
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 const result=await page.evaluate(async()=>{
  const old=document.querySelector('#page-charts iframe');
  let owner='a',mounted=0,disposed=0;
  const options={getOwner:async()=>owner,showPage:(p)=>{document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id==='page-'+p));},mount:async(root)=>{mounted++;root.textContent='Private workspace';return ()=>{disposed++;};}};
  const disabled=PSPTab.createAdvancedChartTab(options);
  const off=disabled.install()===false&&!document.getElementById('page-advancedcharts');
  const tab=PSPTab.createAdvancedChartTab({...options,enabled:true});
  tab.install();document.querySelector('[data-page="advancedcharts"]').click();await tab.enter();
  const separate=document.getElementById('page-advancedcharts').classList.contains('active')&&document.querySelector('#page-charts iframe')===old;
  const adjacent=document.querySelector('[data-page="charts"]').nextElementSibling.dataset.page==='advancedcharts';
  owner='b';await tab.accountChanged();await Promise.resolve();
  const cleared=!document.getElementById('page-advancedcharts').textContent.includes('Private workspace');
  tab.destroy();
  return {off,separate,adjacent,cleared,mounted,disposed,oldStillPresent:document.querySelector('#page-charts iframe')===old};
 });
 assert.deepEqual(result,{off:true,separate:true,adjacent:true,cleared:true,mounted:1,disposed:1,oldStillPresent:true});
 console.log('PASS separate Advanced Charts navigation and original chart preservation');
}finally{await browser.close();}
