import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../team/index.html',import.meta.url),'utf8');
const start=html.indexOf('function historyRowsV548(');
const end=html.indexOf('\nfunction performanceRangeKeyV394',start);
assert.ok(start>=0&&end>start,'history implementation present');
const code=html.slice(start,end);

function harness(handler,opts={}) {
  const calls=[], renders=[], S={token:'fixture-token',loaded:{history:false},history:[],historyCurrent:opts.current||null,metricsAvailable:!!opts.current};
  const selected={month:opts.month||2,year:opts.year||2027};
  const context={db:{rpc:async(name,args)=>{calls.push({name,args});return handler(name,args,calls.length)}},rpcObj:data=>(Array.isArray(data)?data[0]:data)||{},S,selectedMY:()=>({...selected}),renderHistoryLoadingV384:()=>renders.push('loading'),renderTrend:x=>renders.push(x),renderHistory:()=>renders.push('history'),renderHistoryErrorV384:e=>renders.push('error:'+e),handleTeamAuthFailureV365:e=>{if(e?.code==='AUTH'){renders.push('auth');return true}return false},console:{warn:()=>{}}};
  vm.createContext(context);
  vm.runInContext(code,context);
  return {calls,renders,S,selected,load:()=>context.loadHistory(),request:(m,y,n,current=()=>true)=>context.requestTeamHistoryV548(S.token,m,y,n,current)};
}
const timeout={code:'57014',message:'canceling statement due to statement timeout'};
const normal=(args)=>({data:[{month:args.p_month,year:args.p_year}],error:null});
const serial=x=>JSON.parse(JSON.stringify(x));

test('healthy bulk response unchanged, with no additional RPC',async()=>{
  const h=harness(()=>({data:[{month:2},{month:1}],error:null}));
  assert.deepEqual(serial(await h.request(2,2027,2)),[{month:2},{month:1}]);assert.equal(h.calls.length,1);
});
test('timeout retries individual months in descending calendar order, including year boundary',async()=>{
  const h=harness((n,args,i)=>i===1?{error:timeout}:normal(args));
  assert.deepEqual(serial(await h.request(2,2027,4)),[{month:2,year:2027},{month:1,year:2027},{month:12,year:2026},{month:11,year:2026}]);
  assert.deepEqual(h.calls.map(c=>c.args.p_months),[4,1,1,1,1]);assert.ok(h.calls.every(c=>c.args.p_session_token==='fixture-token'&&c.name==='psp_team_history_v385'));
});
test('current metrics still prepended to exactly five previous months',async()=>{
  const h=harness((name,args,i)=>i===1?{error:timeout}:normal(args),{month:1,year:2027,current:{current:true}});
  await h.load();assert.equal(h.S.loaded.history,true);assert.equal(h.S.history.length,6);assert.equal(h.S.history[0].current,true);assert.equal(h.S.history[1].month,12);assert.equal(h.S.history[1].year,2026);assert.ok(h.renders.includes('history'));
});
test('unrelated failures and auth failures are not retried with another RPC',async()=>{
  const h=harness(()=>({error:{code:'AUTH',message:'session invalid'}}));await h.load();
  assert.equal(h.calls.length,1);assert.equal(h.S.loaded.history,false);assert.ok(h.renders.includes('auth'));
});
test('a failed or incomplete individual month cannot publish partial financial history',async()=>{
  for(const incomplete of [false,true]){
    const h=harness((name,args,i)=>i===1?{error:timeout}:i===3?(incomplete?{data:[],error:null}:{error:timeout}):normal(args));
    await h.load();assert.equal(h.calls.length,3);assert.equal(h.S.loaded.history,false);assert.equal(h.S.history.length,0);assert.ok(h.renders.some(x=>x.startsWith('error:')));
  }
});
test('legacy missing-function fallback retained',async()=>{
  const h=harness((n,args,i)=>i===1?{error:{code:'PGRST202',message:'psp_team_history_v385 not found in schema cache'}}:{data:[{month:2},{month:1}],error:null});
  assert.equal((await h.request(2,2027,2)).length,2);assert.equal(h.calls[1].name,'psp_team_history_v208');assert.equal(h.calls[1].args.p_months,2);
});
test('stale month or session abandons fallback and cannot commit old data',async()=>{
  let h;h=harness(async(name,args,i)=>{if(i===1)return {error:timeout};h.selected.month=3;return normal(args)});
  await h.load();assert.equal(h.calls.length,2);assert.equal(h.S.loaded.history,false);assert.equal(h.S.history.length,0);assert.ok(!h.renders.includes('history'));
});
