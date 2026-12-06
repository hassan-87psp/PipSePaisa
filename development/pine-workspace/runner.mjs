// Fixture-only standalone runner; production requires separately reviewed isolation.
import {PineTS,Indicator} from 'pinets';
import {validateInputOverrides} from './input-overrides.mjs';
import {normalizePineOutput} from './pine-output.mjs';
import {createSnapshotProvider,validateSnapshotBars} from './snapshot-provider.mjs';
let input='';
for await(const chunk of process.stdin){
  input+=chunk;
  if(Buffer.byteLength(input)>2097152)throw new Error('Input too large');
}
const request=JSON.parse(input);
if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['source','candles','inputOverrides','snapshot'].includes(k)))throw Error('Invalid Pine request');
const {source,candles:rawCandles,inputOverrides,snapshot}=request;
const candles=validateSnapshotBars(rawCandles);
const overrides=validateInputOverrides(inputOverrides);
if(typeof source!=='string'||Buffer.byteLength(source)>262144||!/^\s*\/\/@version\s*=\s*[56]\s*\r?\n/.test(source))throw new Error('Invalid Pine source');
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
