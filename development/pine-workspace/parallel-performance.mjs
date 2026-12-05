import assert from 'node:assert/strict';import {performance} from 'node:perf_hooks';import os from 'node:os';
import {fixtureManager,fixtureIds} from './parallel-fixtures.mjs';
const percentile=(sorted,p)=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))];
for(const count of [1,2,3]){
 const {manager:m,entries:e}=fixtureManager();const samples=[];let sentAt=0,processed=0;const ids=fixtureIds.slice(0,count);
 await m.startMany(ids.map(id=>({id,symbol:'FIXTURE',options:{onTick:()=>{samples.push(performance.now()-sentAt);processed++;}}})));
 global.gc?.();const before=process.memoryUsage().heapUsed,t=performance.now(),n=20000;
 for(let i=1;i<=n;i++){sentAt=performance.now();e.get(ids[(i-1)%count]).emit(i);}
 const ms=performance.now()-t;assert.equal(processed,n);samples.sort((a,b)=>a-b);const health=m.health();await m.dispose();global.gc?.();
 console.log('PARALLEL BENCHMARK '+JSON.stringify({node:process.version,cpu:os.cpus()[0]?.model,cpus:os.cpus().length,providers:count,events:n,durationMs:ms,throughput:n/ms*1000,medianMs:percentile(samples,.5),p95Ms:percentile(samples,.95),p99Ms:percentile(samples,.99),peakConnections:health.peakConnections,peakSubscriptions:health.peakSubscriptions,peakQueue:health.peakQueue,dedupPeak:health.providers.map(x=>x.adapter.dedupPeak),heapDeltaAfterGc:process.memoryUsage().heapUsed-before,cleanup:m.health().connections}));
}
const {manager:m,entries:e}=fixtureManager();let count=0;await m.startMany(fixtureIds.map(id=>({id,symbol:'FIXTURE',options:{onTick:()=>count++}})));const start=performance.now(),before=process.memoryUsage().heapUsed;let seq=0;while(performance.now()-start<12000){for(const id of fixtureIds)for(let i=0;i<100;i++)e.get(id).emit(++seq);await new Promise(r=>setTimeout(r,10));}const h=m.health(),duration=performance.now()-start;await m.dispose();global.gc?.();assert.equal(m.health().connections,0);assert.equal(h.overflow,0);console.log('PARALLEL SUSTAINED '+JSON.stringify({durationMs:duration,events:count,connections:h.connections,subscriptions:h.subscriptions,queuePeak:h.peakQueue,invalid:h.rejected,heapDeltaAfterGc:process.memoryUsage().heapUsed-before,cleanup:m.health().connections,listeners:m.health().listenerCount}));
