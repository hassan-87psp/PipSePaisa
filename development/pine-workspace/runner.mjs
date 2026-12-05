// Fixture-only standalone runner; production requires separately reviewed isolation.
import {PineTS,Indicator} from 'pinets';
import {validateInputOverrides} from './input-overrides.mjs';
import {normalizePineOutput} from './pine-output.mjs';
let input='';
for await(const chunk of process.stdin){
  input+=chunk;
  if(Buffer.byteLength(input)>2097152)throw new Error('Input too large');
}
const {source,candles,inputOverrides}=JSON.parse(input);
const overrides=validateInputOverrides(inputOverrides);
if(typeof source!=='string'||Buffer.byteLength(source)>262144||!/^\s*\/\/@version\s*=\s*[56]\s*\r?\n/.test(source))throw new Error('Invalid Pine source');
if(!Array.isArray(candles)||!candles.length||candles.length>5000)throw new Error('Invalid candle window');
for(const c of candles){
  if(!Number.isSafeInteger(c.openTime)||!Number.isSafeInteger(c.closeTime)||![c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite))throw new Error('Invalid candle');
}
const {plots}=await new PineTS(candles).run(Object.keys(overrides).length?new Indicator(source,{...overrides}):source);
const result=normalizePineOutput(plots,candles);
process.stdout.write(JSON.stringify(result));
