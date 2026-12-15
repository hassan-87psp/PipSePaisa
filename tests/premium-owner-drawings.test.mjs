import test from 'node:test';import assert from 'node:assert/strict';import {validateDrawings} from '../advancedcharts/owner-drawing-store.mjs';
const sizes={"trendline":2,"rectangle":2,"fibonacci":2,"horizontal":1,"vertical":1,"horizontal-ray":1,"ray":2,"extended":2,"ellipse":2,"triangle":3,"channel":3,"fib-extension":3,"price-label":1,"text":1,"arrow":2,"price-range":2,"date-range":2,"date-price-range":2},p={time:1704067200,price:2000};
test('professional drawing tool anchor counts and style persist exactly',()=>{const rows=Object.entries(sizes).map(([kind,n],i)=>({id:'drawing-'+i,kind,points:Array.from({length:n},(_,j)=>({...p,time:p.time+j*60,price:p.price+j})),color:'#2962ff',style:{fillColor:'#089981',opacity:.4,borderWidth:2,borderStyle:'dashed',extension:'right',text:'Zone',locked:true,hidden:false,textColor:'#131722',textSize:16,textAlign:'right',fillVisible:false,borderVisible:true,borderOpacity:.7}}));assert.deepEqual(validateDrawings(rows),rows);for(const row of rows){assert.throws(()=>validateDrawings([{...row,points:[]}]),/anchors/);}assert.throws(()=>validateDrawings([{...rows[0],kind:'unimplemented'}]),/drawing/);});

import {createDrawingCoordinator,bindDrawingPort,createDrawingPortClient} from '../advancedcharts/owner-drawing-port.mjs';
import {MessageChannel} from 'node:worker_threads';
test('shared authorized drawing books persist creation, edits, deletion, and reject stale saves',async()=>{
 let rows=[],current=true,writes=0;const store={identity:async()=> 'owner',load:async()=>structuredClone(rows),save:async(s,r,v,id)=>{assert.equal(id,'owner');rows=structuredClone(v);writes++;}};
 const coordinator=createDrawingCoordinator({store,owner:'owner',isCurrent:()=>current});
 const a=coordinator.connect(),b=coordinator.connect();let noticesA=0,noticesB=0;const offA=a.subscribe(()=>noticesA++),offB=b.subscribe(()=>noticesB++);
 const row={id:'one',kind:'horizontal',points:[p],color:'#2962ff'};
 assert.deepEqual(await a.load('XAUUSD','1'),[]);assert.deepEqual(await b.load('XAUUSD','1'),[]);
 await a.save('XAUUSD','1',[row],'owner');assert.equal(noticesB,1);assert.equal(noticesA,0);
 await assert.rejects(b.save('XAUUSD','1',[],'owner'),/another pane/);assert.equal(writes,1);
 assert.deepEqual(await b.load('XAUUSD','1'),[row]);const edit={...row,color:'#089981'};
 await b.save('XAUUSD','1',[edit],'owner');assert.equal(noticesA,1);assert.deepEqual(await a.load('XAUUSD','1'),[edit]);
 await a.save('XAUUSD','1',[],'owner');assert.deepEqual(await b.load('XAUUSD','1'),[]);assert.equal(writes,3);
 current=false;await assert.rejects(b.save('XAUUSD','1',[row],'owner'),/Account changed/);offA();offB();coordinator.close();
});
