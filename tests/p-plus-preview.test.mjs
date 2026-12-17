import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {createProtectedRelay,cleanSettings,styled} from '../advancedcharts/protected-indicators.mjs';

const id='44444444-4444-4444-8444-444444444444';
function node(tag){return {tag,style:{},children:[],append(...x){this.children.push(...x);},setAttribute(){},remove(){this.removed=true;}};}
function fixture(state='locked',remaining=20){
 const calls=[],posted=[],ops=[],saved=new Map();const body=node('body'),doc={createElement:node,body,defaultView:{sessionStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}}};
 const relay=createProtectedRelay({doc,isCurrent:()=>true,scripts:async()=>[],post:x=>posted.push(x),
  rpc:async(name)=>name==='psp_protected_library_v1'?[{id,title:'P+',state}]:name==='psp_premium_preview_offer_v1'?[id]:null,
  requestPine:async(op,data)=>{ops.push({op,data});},
  call:async(q)=>{calls.push(q);return {status:200,body:{tag:'a',...(state==='locked'?{previewRemainingMs:remaining}:{})}};}});
 return {relay,calls,posted,ops,saved,body,doc};
}
const click=relay=>relay.message({type:'psp-library',id,action:'add'});
const calculate=relay=>relay.message({type:'psp-protected-request',id:1,query:{id,symbol:'XAUUSD',resolution:'15'}});
test('preview expires and removes only P+, then links to MT5; Close clears preview restoration',async()=>{
 const {relay,calls,ops,saved,body,posted}=fixture();
 try{
  await relay.start();click(relay);await wait(1);calculate(relay);await wait(2);
  assert.match(calls[0].previewPage,/^[a-f\d-]{36}$/);assert.equal(posted[0].ok,true);
  await wait(30);const remove=ops.find(x=>x.op==='remove');assert.equal(remove.data.id,'protected:'+id);
  const banner=body.children.at(-1);assert.equal(banner.children[1].href,'/eaindicator/?apply=p-plus-matrix-pro-mt5');assert.equal(banner.children[2].textContent,'Close');
  calculate(relay);await wait(1);assert.equal(calls.length,1);assert.equal(saved.size,1);banner.children[2].onclick();assert.equal(saved.size,0);assert.equal(banner.removed,true);
 }finally{relay.close();}
});
test('approved members run without a preview token or removal timer',async()=>{
 const {relay,calls,ops}=fixture('approved');
 try{await relay.start();click(relay);await wait(1);calculate(relay);await wait(30);assert.equal(calls[0].previewPage,undefined);assert.equal(ops.some(x=>x.op==='remove'),false);}
 finally{relay.close();}
});

test('hide P+ labels and zone captions without removing zones, lines, candles or panel',()=>{
 const source={"plots":[],"candles":[],"boxes":[{"id":"z","text":"P+ Buying Zone","bgcolor":"#ff00ff"}],"labels":[{"id":"l","text":"P+"}],"lines":[{"id":"ln"}],"tables":[{"id":"panel"}],"barColors":[{"id":"bar"}]};
 const saved=JSON.parse(JSON.stringify(cleanSettings({groups:{labels:{visible:false}}})));
 for(const timeframe of ['1','60']){const out=styled(source,saved,timeframe);
  assert.deepEqual(out.labels,[]);assert.deepEqual(out.boxes,[{...source.boxes[0],text:''}]);
  for(const key of ['lines','tables','barColors','candles'])assert.deepEqual(out[key],source[key]);
 }
 assert.equal(source.boxes[0].text,'P+ Buying Zone');assert.deepEqual(styled(source,cleanSettings({}),'1').labels,source.labels);
});
