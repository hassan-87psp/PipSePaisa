// Deliberately bounded test workloads, built into a separate CI-only image.
import {readFileSync,writeFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import assert from 'node:assert/strict';
const body=JSON.parse(readFileSync(0,'utf8'));
const mode=body.source;
if(mode==='cpu'){while(true){}}
if(mode==='memory'){const buffers=[];for(let i=0;i<64;i++)buffers.push(Buffer.alloc(16*1024*1024,1));throw Error('Memory boundary was not enforced');}
if(mode==='oversized'){process.stdout.write('x'.repeat(9*1024*1024));}
else if(mode==='invalid'){process.stdout.write(JSON.stringify([{title:'bad',points:[{time:0,value:1}]}]));}
else if(mode==='objects'){process.stdout.write(JSON.stringify([{kind:'graphics',title:'too many',objects:Array(501).fill({})}]));}
else if(mode==='sandbox'){
 assert.equal(process.getuid(),1000);
 assert.deepEqual(Object.keys(networkInterfaces()),['lo']);
 assert.throws(()=>writeFileSync('/app/probe-write','test'),/EROFS|EACCES/);
 const status=readFileSync('/proc/self/status','utf8');
 assert.match(status,/CapEff:\s*0000000000000000/);assert.match(status,/NoNewPrivs:\s*1/);
 assert.equal(process.env.PSP_SUPABASE_PUBLIC_KEY,undefined);
 assert.equal(process.env.SERVICE_ROLE_KEY,undefined);
 assert.equal(readFileSync('/sys/fs/cgroup/memory.max','utf8').trim(),'268435456');
 assert.equal(readFileSync('/sys/fs/cgroup/pids.max','utf8').trim(),'64');
 const [quota,period]=readFileSync('/sys/fs/cgroup/cpu.max','utf8').trim().split(/\s+/).map(Number);assert.equal(quota/period,.5);
 process.stdout.write(JSON.stringify([{title:'Sandbox passed',points:[{time:body.candles[0].openTime/1000,value:1}]}]));
}else if(!['cpu','memory','oversized','invalid','objects'].includes(mode)){process.exitCode=1;}
