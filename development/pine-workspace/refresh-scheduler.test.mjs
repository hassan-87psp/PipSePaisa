import test from 'node:test';
import assert from 'node:assert/strict';
import {createRefreshScheduler} from './refresh-scheduler.mjs';
function clock(){const queue=new Map();let id=0;return {queue,setTimer(fn){queue.set(++id,fn);return id;},clearTimer(id){queue.delete(id);},async tick(){const item=queue.entries().next().value;if(item){queue.delete(item[0]);item[1]();}await Promise.resolve();await Promise.resolve();}};}
test('coalesces rapid updates and schedules only latest pending refresh after active work',async()=>{
 const c=clock();let calls=0,release;const s=createRefreshScheduler({...c,run:()=>{calls++;return new Promise(r=>release=r);}});
 for(let i=0;i<100;i++)s.request();assert.equal(c.queue.size,1);await c.tick();assert.equal(calls,1);
 for(let i=0;i<100;i++)s.request();assert.equal(c.queue.size,0);release();await Promise.resolve();assert.equal(c.queue.size,1);
 await c.tick();assert.equal(calls,2);s.dispose();release();await Promise.resolve();assert.equal(c.queue.size,0);
});
test('clear cancels queued context and errors do not permanently stop refresh',async()=>{
 const c=clock();let calls=0,errors=0;const s=createRefreshScheduler({...c,run:async()=>{calls++;if(calls===1)throw Error('fixture');},onError:()=>errors++});
 s.request();s.clear();await c.tick();assert.equal(calls,0);s.request();await c.tick();assert.equal(errors,1);
 s.request();await c.tick();assert.equal(calls,2);s.dispose();s.request();assert.equal(c.queue.size,0);
});
