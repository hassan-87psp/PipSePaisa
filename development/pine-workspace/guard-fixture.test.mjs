import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createIsolatedBroker} from './isolated-broker.mjs';
const candles=[{openTime:1704067200000,closeTime:1704067259999,open:100,high:102,low:99,close:101,volume:100}];
const broker=createIsolatedBroker({image:'psp-pine-guard-fixture',concurrency:1,maxQueue:1,perAccount:1,timeoutMs:3500});
try{
 const run=(account,source,options)=>broker.run(account,{source,candles},options);
 assert.equal((await run('A','sandbox'))[0].title,'Sandbox passed');
 const cpu=run('A','cpu');const queued=run('B','sandbox');
 await assert.rejects(run('C','sandbox'),/quota/);
 await assert.rejects(cpu,/timeout/);assert.equal((await queued)[0].title,'Sandbox passed');
 await assert.rejects(run('A','memory'),/rejected|timeout/);
 await assert.rejects(run('A','oversized'),/output limit/);
 await assert.rejects(run('A','invalid'),/Invalid runtime output/);
 await assert.rejects(run('A','objects'),/Invalid runtime output/);
 assert.equal((await run('B','sandbox'))[0].title,'Sandbox passed');
 assert.deepEqual(broker.stats(),{active:0,queued:0,accounts:0,closed:false});
 assert.equal(execFileSync('docker',['ps','-aq','--filter','label=psp.pine.isolated=true'],{encoding:'utf8'}).trim(),'');
 const missing=createIsolatedBroker({image:'psp-pine-missing-fixture',timeoutMs:3500});
 try{await assert.rejects(missing.run('A',{source:'sandbox',candles}),/creation failed/);assert.equal(missing.stats().closed,true);await assert.rejects(missing.run('A',{source:'sandbox',candles}),/unavailable/);}finally{missing.dispose();}
 console.log('PASS OS boundary: non-root, no network, read-only filesystem, cgroup CPU/memory/pids, no capabilities, no-new-privileges, oversized and malformed output, graphic limit, queue, CPU deadline, memory pressure, startup failure and recovery');
}finally{broker.dispose();}
