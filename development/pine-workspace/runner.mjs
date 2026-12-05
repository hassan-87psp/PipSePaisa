// Fixture-only standalone runner; production requires separately reviewed isolation.
import {PineTS,Indicator} from 'pinets';
import {validateInputOverrides} from './input-overrides.mjs';
let input='';
for await(const chunk of process.stdin){
  input+=chunk;
  if(Buffer.byteLength(input)>2097152)throw new Error('Input too large');
}
const {source,candles,inputOverrides}=JSON.parse(input);
const overrides=validateInputOverrides(inputOverrides);
if(typeof source!=='string'||Buffer.byteLength(source)>65536||!/^\s*\/\/@version\s*=\s*[56]\s*\r?\n/.test(source))throw new Error('Invalid Pine source');
if(!Array.isArray(candles)||!candles.length||candles.length>5000)throw new Error('Invalid candle window');
for(const c of candles){
  if(!Number.isSafeInteger(c.openTime)||!Number.isSafeInteger(c.closeTime)||![c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite))throw new Error('Invalid candle');
}
const {plots}=await new PineTS(candles).run(Object.keys(overrides).length?new Indicator(source,{...overrides}):source);
const result=Object.entries(plots).filter(([,p])=>Array.isArray(p.data)&&p.data.some(x=>Number.isFinite(x.value))).map(([title,p])=>({
  title:title.slice(0,120),points:p.data.filter(x=>Number.isFinite(x.value)).map(x=>({time:Math.floor(x.time/1000),value:x.value}))
}));
if(result.length>32||result.some(p=>p.points.length>candles.length))throw new Error('Plot limit exceeded');
process.stdout.write(JSON.stringify(result));
