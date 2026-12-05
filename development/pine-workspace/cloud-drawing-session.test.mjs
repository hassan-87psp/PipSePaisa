import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudDrawingSession} from './cloud-drawing-session.mjs';
const row={id:'d1',kind:'horizontal',points:[{time:1704067200,price:2000}],color:'#2962ff'};
test('drawing saves retry without silently reloading stale cloud rows',async()=>{
 const db=new Map(),statuses=[];let fail=true;
 const c=createCloudDrawingSession({client:{load:async(s,r)=>db.get(s+r)||[],save:async(s,r,rows)=>{if(fail)throw Error('offline');db.set(s+r,rows);},close(){}},onStatus:s=>statuses.push(s)});
 await c.open('XAUUSD','1');await assert.rejects(c.replace([row]),/offline/);
 await c.open('XAUUSD','5');assert.deepEqual(c.rows(),[]);
 await c.open('XAUUSD','1');assert.deepEqual(c.rows(),[row]);assert.equal(statuses.at(-1),'Unsaved drawings');
 fail=false;await c.retry();assert.equal(statuses.at(-1),'Cloud saved');assert.deepEqual(db.get('XAUUSD1'),[row]);c.close();
});
