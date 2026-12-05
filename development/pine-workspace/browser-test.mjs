import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {PineTS} from 'pinets';
import {normalizePineOutput} from './pine-output.mjs';
const bundle=await build({entryPoints:['chart-adapter.mjs'],bundle:true,write:false,format:'iife',globalName:'PSPChart',platform:'browser'});
const candles=Array.from({length:30},(_,i)=>({openTime:1704067200000+i*60000,closeTime:1704067259999+i*60000,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
const {plots}=await new PineTS(candles).run('//@version=6\nindicator("SMA", overlay=true)\nplot(ta.sma(close, 3), "SMA")');
const lines=Object.entries(plots).filter(([,p])=>Array.isArray(p.data)&&p.data.some(x=>Number.isFinite(x.value))).map(([title,p])=>({title,points:p.data.filter(x=>Number.isFinite(x.value)).map(x=>({time:Math.floor(x.time/1000),value:x.value}))}));
const graphicsSource='//@version=6\nindicator("Drawing fixture", overlay=true)\nif barstate.islast\n    line.new(bar_index-5, low[5], bar_index, high, color=color.red)\n    box.new(bar_index-5, high, bar_index, low[5], bgcolor=color.new(color.red,80), border_color=color.red)\n    label.new(bar_index-2, high[2], "Synthetic", color=color.red, textcolor=color.white)\nplotshape(close>open,title="Signal",style=shape.triangleup,location=location.belowbar,color=color.green)';
const graphics=normalizePineOutput((await new PineTS(candles).run(graphicsSource)).plots,candles);
const filled=normalizePineOutput((await new PineTS(candles).run('//@version=6\nindicator("Fill fixture",overlay=true)\na=plot(high,"Upper")\nb=plot(low,"Lower")\nfill(a,b,color=color.new(color.red,80))')).plots,candles);
const panel=normalizePineOutput((await new PineTS(candles).run('//@version=6\nindicator("Table fixture",overlay=true)\nvar t=table.new(position.top_right,2,2)\nif barstate.islast\n    table.cell(t,0,0,"Test panel")\n    table.cell(t,1,1,str.tostring(close))\nbarcolor(close>open?color.green:color.red)')).plots,candles);
const browser=await chromium.launch({headless:true});
try{
  for(const size of [{width:1440,height:900},{width:390,height:844}]){
    const page=await browser.newPage({viewport:size});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<div id="chart" style="width:100%;height:70vh"></div>');
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    const result=await page.evaluate(({candles,lines})=>{
      const adapter=PSPChart.createPineChart(document.querySelector('#chart'));
      adapter.setCandles(candles);
      const layer=adapter.add('fixture',lines);
      const count=adapter.layerCount();
      const tail=layer.series[0].data().at(-1).value;
      adapter.updateCandle({...candles.at(-1),close:130});
      adapter.remove(layer);
      const removed=adapter.layerCount()===0;
      const canvases=document.querySelectorAll('#chart canvas').length;adapter.dispose();return {count,tail,removed,canvases};
    },{candles,lines});
    assert.equal(result.count,1);assert.equal(result.tail,129);assert.equal(result.removed,true);assert.ok(result.canvases>0);assert.deepEqual(errors,[]);
    await page.evaluate(({candles,graphics})=>{window.fixtureAdapter=PSPChart.createPineChart(document.querySelector('#chart'));window.fixtureAdapter.setCandles(candles);window.fixtureLayer=window.fixtureAdapter.add('graphics',graphics);},{candles,graphics});
    await page.waitForFunction(()=>document.querySelector('[data-pine-graphics]')?.dataset.drawn==='3');
    const pixels=await page.locator('[data-pine-graphics]').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some((x,i)=>i%4===3&&x>0);});assert.ok(pixels,'Graphics must produce visible pixels');
    await page.evaluate(()=>window.fixtureAdapter.remove(window.fixtureLayer));await page.waitForFunction(()=>document.querySelector('[data-pine-graphics]')?.dataset.drawn==='0');
    await page.evaluate(filled=>{window.fixtureLayer=window.fixtureAdapter.add('fill',filled);},filled);
    await page.waitForFunction(()=>Number(document.querySelector('[data-pine-graphics]')?.dataset.drawn)>0);
    assert.ok(await page.locator('[data-pine-graphics]').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((x,i)=>i%4===3&&x>0)));
    await page.evaluate(panel=>{window.panelLayer=window.fixtureAdapter.add('panel',panel);},panel);
    await page.locator('[data-pine-table="top_right"]').getByText('Test panel').waitFor();assert.ok(await page.locator('[data-pine-table="top_right"]').getByText('130',{exact:true}).isVisible());
    await page.evaluate(()=>window.fixtureAdapter.remove(window.panelLayer));assert.equal(await page.locator('[data-pine-table]').count(),0);
    await page.evaluate(()=>window.fixtureAdapter.dispose());
    await page.close();console.log('PASS native Pine line/box/label renderer and cleanup',size);
  }
}finally{await browser.close();}
