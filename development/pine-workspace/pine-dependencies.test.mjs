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
