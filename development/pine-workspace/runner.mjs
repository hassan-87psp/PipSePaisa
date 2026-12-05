// Fixture-only standalone runner; production requires separately reviewed isolation.
import {PineTS,Indicator} from 'pinets';
import {validateInputOverrides} from './input-overrides.mjs';
import {normalizePineOutput} from './pine-output.mjs';
import {createSnapshotProvider} from './snapshot-provider.mjs';
let input='';
for await(const chunk of process.stdin){
  input+=chunk;
  if(Buffer.byteLength(input)>2097152)throw new Error('Input too large');
}
const {source,candles,inputOverrides,snapshot}=JSON.parse(input);
const overrides=validateInputOverrides(inputOverrides);
if(typeof source!=='string'||Buffer.byteLength(source)>262144||!/^\s*\/\/@version\s*=\s*[56]\s*\r?\n/.test(source))throw new Error('Invalid Pine source');
if(!Array.isArray(candles)||!candles.length||candles.length>5000)throw new Error('Invalid candle window');
for(const c of candles){
  if(!Number.isSafeInteger(c.openTime)||!Number.isSafeInteger(c.closeTime)||![c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite))throw new Error('Invalid candle');
}
let pine;
if(snapshot){
 const prepared=createSnapshotProvider({...snapshot,candles});
 pine=new PineTS(prepared.provider,snapshot.symbol,prepared.chartTf,prepared.candles.length);
}else pine=new PineTS(candles);
const {plots}=await pine.run(Object.keys(overrides).length?new Indicator(source,{...overrides}):source);
const result=normalizePineOutput(plots,candles);
const serialized=JSON.stringify(result);
if(Buffer.byteLength(serialized)>8*1024*1024)throw Error('Pine output size limit exceeded');
process.stdout.write(serialized);
