import test from 'node:test';
import assert from 'node:assert/strict';
import {createDrawingWorkspace,validateDrawings} from './drawing-store.mjs';
const row={id:'drawing-1',kind:'trendline',color:'#abcdef',points:[{time:1796385600,price:3650},{time:1796385660,price:3652}]};
test('drawings save and restore only in their account, symbol and timeframe',async()=>{
 let uid='A';const db=new Map();
 const key=(s,r,u)=>[u,s,r].join('|');
 const store={identity:async()=>uid,load:async(s,r)=>db.get(key(s,r,uid))||[],save:async(s,r,rows,expected)=>{assert.equal(expected,uid);db.set(key(s,r,uid),structuredClone(rows));}};
 const mount=()=>createDrawingWorkspace({store,render:()=>{}});
 const a=mount();await a.open('XAUUSD','1');await a.replace([row]);a.dispose();
 const b=mount();await b.open('XAUUSD','1');assert.deepEqual(b.rows(),[row]);await b.open('XAUUSD','5');assert.deepEqual(b.rows(),[]);
 await b.open('EURUSD','1');assert.deepEqual(b.rows(),[]);b.dispose();
 uid='B';const c=mount();await c.open('XAUUSD','1');assert.deepEqual(c.rows(),[]);c.dispose();
});
test('identity switch blocks queued write; rejects invalid anchors and duplicates',async()=>{
 let uid='A',writes=0;const statuses=[];
 const store={identity:async()=>uid,load:async()=>[],save:async()=>writes++};
 const w=createDrawingWorkspace({store,render:()=>{},onStatus:s=>statuses.push(s)});
 await w.open('XAUUSD','1');uid='B';await assert.rejects(w.replace([row]),/Account changed/);assert.equal(writes,0);assert.equal(statuses.at(-1),'unsaved');
 assert.throws(()=>validateDrawings([row,row]),/Invalid drawing/);
 assert.throws(()=>validateDrawings([{...row,points:[{time:1,price:NaN},row.points[1]]}]),/Invalid drawing point/);w.dispose();
});
