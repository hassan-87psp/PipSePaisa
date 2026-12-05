import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverPineDependencies as discover} from './pine-dependencies.mjs';
const run=source=>discover({source,resolution:'5'});
test('static same-symbol security calls discover distinct literal timeframes including nested expressions',()=>{
 const code='// request.security("BAD","999",close)\nplot(request.security(syminfo.tickerid,"60",ta.ema(close,3)))\nplot(request.security(symbol=syminfo.tickerid,timeframe="1D",expression=request.security(syminfo.tickerid,"60",close)))';
 assert.deepEqual(run(code).resolutions,['60','D']);
 assert.deepEqual(run('label.new(bar_index,close,"request.security(BAD)");plot(request.security("",timeframe.period,close))').resolutions,[]);
});
test('unsupported dynamic requests and external symbols explicitly reject',()=>{
 for(const code of ['request.security(syminfo.tickerid,tf,close)','request.security("EURUSD","60",close)','request.security_lower_tf(syminfo.tickerid,"1",close)','request.security(syminfo.tickerid,"7",close)'])assert.throws(()=>run(code),/Unsupported|not supported|requires/);
 assert.deepEqual(run('request.security(syminfo.tickerid,"W",close)').resolutions,['W']);
 assert.deepEqual(run('plot(close)').resolutions,[]);
});

test('constant and timeframe-input dependencies resolve defaults, overrides and literal branches',()=>{
 const src='const string TF = "60"\nchosen=input.timeframe("240","Higher",options=["60","240"])\nplot(request.security(syminfo.tickerid,TF,close))\nplot(request.security(syminfo.tickerid,chosen,close))';
 assert.deepEqual(run(src).resolutions,['60','240']);
 assert.deepEqual(discover({source:src,resolution:'5',inputOverrides:{Higher:'60'}}).resolutions,['60']);
 assert.throws(()=>discover({source:src,resolution:'5',inputOverrides:{Higher:'D'}}),/Invalid timeframe input/);
 assert.deepEqual(run('plot(request.security(syminfo.tickerid,close>open?"60":"240",close))').resolutions,['60','240']);
 assert.throws(()=>run('const string TF = "60"\nTF := "240"\nplot(request.security(syminfo.tickerid,TF,close))'),/requires/);
});
test('timeframe and session inputs expose scalar settings without rewriting source',async()=>{
 const {describePineInputs}=await import('./pine-input-schema.mjs');
 const rows=describePineInputs('tf=input.timeframe("60","Timeframe",options=["60","240"])\nsess=input.session("0930-1600","Session")');
 assert.deepEqual(rows.map(({type,variable,value})=>({type,variable,value})),[{type:'timeframe',variable:'tf',value:'60'},{type:'session',variable:'sess',value:'0930-1600'}]);
});
