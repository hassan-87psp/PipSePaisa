// Run with node --test tests/account-verification-session.test.cjs
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(process.env.PSP_AV_SOURCE||path.join(__dirname,'..','account-verification-v49.js'),'utf8');

function fixture(initial){
  let now=100000,seq=0,calls=0,rpcCalls=0,next=initial;
  const timers=new Map(),window={addEventListener(){}};
  const ctx={window,currentProfile:{id:'test-fixture'},document:{readyState:'loading',addEventListener(){},querySelector(){return null},querySelectorAll(){return []}},
    Date:class extends Date{static now(){return now}},
    setTimeout(fn,delay){const id=++seq;timers.set(id,{fn,at:now+delay});return id},
    clearTimeout(id){timers.delete(id)},console:{warn(){}},
    sb:{auth:{async getSession(){calls++;return await next()}},async rpc(name){rpcCalls++;return {data:name.includes('snapshot')?{email_verified:true,submission_status:'not_submitted'}:{}}}}
  };
  vm.runInNewContext(source,ctx);
  const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
  async function advance(ms){
    const target=now+ms;
    await flush();
    for(let n=0;;n++){
      const entry=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!entry||entry[1].at>target)break;
      if(n>=500)throw new Error('Unexpected timer storm');
      timers.delete(entry[0]);now=entry[1].at;entry[1].fn();await flush();
    }
    now=target;await flush();
  }
  return {load:()=>window.PSPAccountVerification.load(true,true),get state(){return window.PSPAccountVerification.getState()},get calls(){return calls},get rpcCalls(){return rpcCalls},get pending(){return timers.size},advance,flush,setResponse(fn){next=fn},signOut(){ctx.currentProfile=null}};
}
const missing=()=>({data:{session:null},error:null});
const valid=()=>({data:{session:{access_token:'local-fixture-only'}},error:null});
const limited=()=>({data:{session:null},error:{status:429,code:'over_request_rate_limit'}});
test('Concurrent missing-session load calls are coalesced; automatic retries stop',async()=>{
  const f=fixture(missing);
  const loads=Array.from({length:12},()=>f.load());
  await f.advance(260);await Promise.all(loads);
  assert.equal(f.calls,2);assert.equal(f.pending,1);assert.equal(f.rpcCalls,0);
  await f.advance(10000);
  assert.equal(f.calls,6);assert.equal(f.pending,0);assert.equal(f.rpcCalls,0);
});
test('429 observes cooldown and performs at most two automatic retries',async()=>{
  const f=fixture(limited);await f.load();
  assert.equal(f.calls,1);assert.equal(f.pending,1);
  await f.advance(29999);await Promise.all(Array.from({length:10},()=>f.load()));
  assert.equal(f.calls,1);
  await f.advance(1);assert.equal(f.calls,2);
  await f.advance(30000);assert.equal(f.calls,3);
  await f.advance(120000);assert.equal(f.calls,3);assert.equal(f.pending,0);assert.equal(f.rpcCalls,0);
});
test('Missing session during initial restore gets the existing short grace retry',async()=>{
  let count=0;const f=fixture(()=>++count===1?missing():valid());
  const result=f.load();await f.advance(260);await result;
  assert.equal(f.calls,2);assert.equal(f.rpcCalls,3);assert.equal(f.state.email_verified,true);assert.equal(f.pending,0);
});
test('Successful concurrent load still reads the authoritative RPCs once',async()=>{
  const f=fixture(valid);await Promise.all(Array.from({length:12},()=>f.load()));
  assert.equal(f.calls,1);assert.equal(f.rpcCalls,3);assert.equal(f.state.email_verified,true);assert.equal(f.state.can_access,false);
});
test('After cooldown, a restored session reads server verification state',async()=>{
  const f=fixture(limited);await f.load();f.setResponse(valid);await f.advance(30000);
  assert.equal(f.calls,2);assert.equal(f.rpcCalls,3);assert.equal(f.pending,0);assert.equal(f.state.email_verified,true);
});
test('Signed-out load cancels pending session retries and makes no RPC',async()=>{
  const f=fixture(missing);const p=f.load();await f.advance(260);await p;
  f.signOut();await f.load();await f.advance(120000);
  assert.equal(f.calls,2);assert.equal(f.rpcCalls,0);assert.equal(f.pending,0);assert.equal(f.state,null);
});
test('Thrown auth error is bounded and does not query protected RPCs',async()=>{
  const f=fixture(()=>{throw Object.assign(new Error('rate limit'),{status:429})});
  await f.load();await f.advance(180000);
  assert.equal(f.calls,3);assert.equal(f.pending,0);assert.equal(f.rpcCalls,0);
});
