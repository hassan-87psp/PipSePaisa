// Internal acceptance only: actual browser -> public Biquote feed -> chart -> trusted fixture plot.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {PineTS} from 'pinets';
const goldResponse=await fetch('https://biquote.io/api/XAUUSD',{signal:AbortSignal.timeout(15000)});
if(!goldResponse.ok)throw new Error('Gold market-state request failed');
const goldQuote=await goldResponse.json();
const liveSymbol=String(goldQuote.marketState).toLowerCase()==='closed'?'BTCUSD':'XAUUSD';
console.log('Selected actual live instrument',liveSymbol,'Gold market state',goldQuote.marketState);
const source=`
import * as signalR from '@microsoft/signalr';
import {createManagedBiquoteFeed} from './biquote-feed.mjs';
import {createPineChart} from './chart-adapter.mjs';
import {createLiveChartController} from './live-chart-controller.mjs';
const chart=createPineChart(document.getElementById('chart'));
window.metrics={quotes:0,prices:[],status:'starting'};
const feed=createManagedBiquoteFeed({signalR});
const controller=createLiveChartController({feed,chart,onStatus:s=>window.metrics.status=s.state,onQuote:q=>{window.metrics.quotes++;window.metrics.prices.push(q.mid);}});
window.snapshot=()=>controller.candles();
window.addFixture=plots=>{chart.add('trusted-fixture',plots);return chart.layerCount();};
window.finish=async()=>{await controller.dispose();await feed.dispose();chart.dispose();};
controller.open(${JSON.stringify(liveSymbol)},'1').catch(e=>{window.metrics.error=e.message;});
`;
const bundle=await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',platform:'browser'});
const server=createServer((req,res)=>{
 if(req.url==='/bundle.js'){res.writeHead(200,{'Content-Type':'application/javascript'});return res.end(bundle.outputFiles[0].text);}
 res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><html><body><div id="chart" style="width:100%;height:70vh"></div><script src="/bundle.js"></script></body></html>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>window.metrics?.quotes>=3||window.metrics?.error,{},{timeout:45000});
 const metrics=await page.evaluate(()=>window.metrics);
 assert.ifError(metrics.error);assert.ok(metrics.quotes>=3);assert.ok(new Set(metrics.prices).size>=2);
 const candles=await page.evaluate(()=>window.snapshot());assert.ok(candles.length>=20);
 const {plots}=await new PineTS(candles).run('//@version=6\nindicator("SMA", overlay=true)\nplot(ta.sma(close, 3), "SMA")');
 const lines=Object.entries(plots).filter(([,p])=>Array.isArray(p.data)&&p.data.some(x=>Number.isFinite(x.value))).map(([title,p])=>({title,points:p.data.filter(x=>Number.isFinite(x.value)).map(x=>({time:Math.floor(x.time/1000),value:x.value}))}));
 assert.ok(lines.length>0);assert.equal(await page.evaluate(p=>window.addFixture(p),lines),1);
 assert.ok(await page.locator('#chart canvas').count());assert.deepEqual(errors,[]);
 console.log('PASS live browser feed and trusted Pine fixture',{quotes:metrics.quotes,distinct:new Set(metrics.prices).size,bars:candles.length});
 await page.evaluate(()=>window.finish());
}finally{if(browser)await browser.close();server.close();}
