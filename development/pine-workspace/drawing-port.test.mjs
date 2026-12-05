import test from 'node:test';
import assert from 'node:assert/strict';
import {MessageChannel} from 'node:worker_threads';
import {bindDrawingPort,createDrawingPortClient} from './drawing-port.mjs';
const row={id:'d1',kind:'horizontal',points:[{time:1704067200,price:2000}],color:'#2962ff'};
function fixture(){
 let uid='A';const db=new Map();let writes=0;
 return {setOwner(v){uid=v},get writes(){return writes},store:{identity:async()=>uid,load:async(s,r)=>db.get([uid,s,r].join('/'))||[],save:async(s,r,rows,expected)=>{assert.equal(expected,uid);writes++;db.set([uid,s,r].join('/'),structuredClone(rows));}}};
}
async function connect(f,owner){const ch=new MessageChannel();const parent=await bindDrawingPort({port:ch.port1,store:f.store,owner});const child=createDrawingPortClient(ch.port2,{timeoutMs:1000});return {parent,child,close(){child.close();parent.close()}};}
test('drawing bridge retains across reconnect and isolates symbol, timeframe and account',async()=>{
 const f=fixture();let c=await connect(f,'A');
 try{await c.child.save('XAUUSD','1',[row]);assert.deepEqual(await c.child.load('XAUUSD','1'),[row]);assert.deepEqual(await c.child.load('EURUSD','1'),[]);assert.deepEqual(await c.child.load('XAUUSD','5'),[]);}finally{c.close();}
 c=await connect(f,'A');try{assert.deepEqual(await c.child.load('XAUUSD','1'),[row]);f.setOwner('B');await assert.rejects(c.child.load('XAUUSD','1'),/failed/);await assert.rejects(c.child.save('XAUUSD','1',[]),/failed/);assert.equal(f.writes,1);}finally{c.close();}
 c=await connect(f,'B');try{assert.deepEqual(await c.child.load('XAUUSD','1'),[]);}finally{c.close();}
});
test('drawing port rejects invalid chart context and invalid drawing without storage write',async()=>{
 const f=fixture(),c=await connect(f,'A');
 try{assert.throws(()=>c.child.load('../other','1'),/Invalid chart key/);await assert.rejects(c.child.save('XAUUSD','1',[{...row,points:[{time:1,price:NaN}]}]),/Invalid drawing/);assert.equal(f.writes,0);}finally{c.close();}
});
