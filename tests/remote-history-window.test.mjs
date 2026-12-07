import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../advancedcharts/gold-history-view.js',import.meta.url),'utf8');
function harness(){
 const nodes=Object.fromEntries(['status','resolution','older','retry','history-theme','chart'].map(k=>[k,{dataset:{},setAttribute(){},value:'1',disabled:false,textContent:''}]));
 const requests=[],listeners={},renderSizes=[];let rendered=[],range={from:100,to:180},visibleHandler;
 const scale={getVisibleLogicalRange:()=>range,setVisibleLogicalRange:r=>{range={...r};},fitContent(){range={from:Math.max(0,rendered.length-200),to:rendered.length-1};},subscribeVisibleLogicalRangeChange:f=>{visibleHandler=f;}};
 const chart={addSeries:()=>({setData(a){rendered=Array.from(a);renderSizes.push(a.length);}}),timeScale:()=>scale,applyOptions(){}};
 const parent={postMessage:m=>requests.push(m)};
 const context={document:{getElementById:k=>nodes[k],body:{dataset:{}}},location:{hash:'#fixture-owner-1234567890',search:''},URLSearchParams,Event:class{},parent,LightweightCharts:{createChart:()=>chart,CandlestickSeries:{}},setTimeout:()=>1,clearTimeout(){},window:{parent,LightweightCharts:true,addEventListener:(n,f)=>listeners[n]=f,dispatchEvent(){}},console};
 vm.runInNewContext(code,context);
 const base=Date.UTC(2024,0,1);
 function reply(count=1000){const m=requests.at(-1),before=m.query.before??base;const bars=Array.from({length:count},(_,i)=>({time:before-(count-i)*60000,open:100,high:102,low:99,close:101}));listeners.message({source:parent,origin:'https://www.pipsepaisa.com',data:{nonce:m.nonce,type:'psp-gold-history-result',id:m.id,ok:true,page:{resolution:m.query.resolution,priceBasis:'bid',live:false,bars,nextBefore:bars[0]?.time??null}}});}
 return {nodes,requests,renderSizes,reply,rows:()=>rendered,range:()=>range,scroll:r=>{range=r;visibleHandler(r);}};
}
test('existing authenticated historical viewer renders at most 12K candles across 20K loaded',()=>{
 const h=harness();h.reply();for(let i=1;i<20;i++){h.nodes.older.onclick();h.reply();}
 assert.equal(h.requests.length,20);assert.match(h.nodes.status.textContent,/20,000 candles/);assert.equal(h.rows().length,12000);assert.ok(h.renderSizes.every(n=>n<=12000));
 const start=Number(h.nodes.status.dataset.windowStart);assert.ok(start>0);
 const before=h.rows()[100].time;h.scroll({from:100,to:180});
 const next=Number(h.nodes.status.dataset.windowStart);assert.ok(next<start);assert.equal(h.rows()[h.range().from].time,before);
 const req=h.requests.length;h.scroll({from:11850,to:11900});assert.equal(h.requests.length,req);assert.ok(Number(h.nodes.status.dataset.windowStart)>next);
});
test('resolution change resets old window and sends fresh request',()=>{
 const h=harness();h.reply();h.nodes.resolution.value='5';h.nodes.resolution.onchange();assert.equal(h.rows().length,0);assert.equal(h.requests.at(-1).query.resolution,'5');assert.equal(h.requests.at(-1).query.before,undefined);h.reply(10);assert.equal(h.rows().length,10);assert.equal(h.nodes.status.dataset.windowStart,'0');
});
