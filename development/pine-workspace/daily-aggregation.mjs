// Only completed, contiguous UTC daily periods for verified 24x7 instruments.
// Forex, exchange holidays, DST sessions and unapproved data reuse fail closed.
import {validateSnapshotBars} from './snapshot-provider.mjs';
const DAY=86400000;
function periodStart(ms,tf){
 const d=new Date(ms);
 if(tf==='W')return ms-((d.getUTCDay()+6)%7)*DAY;
 return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);
}
function periodEnd(start,tf){const d=new Date(start);return tf==='W'?start+7*DAY:Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);}
export function aggregateCompleteDaily(rows,tf,{symbolInfo,allowDerived=false,asOf}={}){
 if(!['W','M'].includes(tf)||allowDerived!==true||symbolInfo?.timezone!=='UTC'||symbolInfo?.session!=='24x7'||!Number.isSafeInteger(asOf))throw Error('Weekly/monthly history requires approved complete UTC 24x7 daily data');
 const validated=validateSnapshotBars(rows.map(r=>({...r,volume:r.volume??0}))),groups=new Map();
 const source=rows[0];if(rows.some(r=>['provider','instrument','providerSymbol','priceBasis','contract'].some(k=>r[k]!==source[k])))throw Error('Incompatible daily history identity');
 const bars=validated.map((r,i)=>({...rows[i],...r,volume:rows[i].volume??null}));
 for(const bar of bars){
  if(bar.openTime%DAY!==0||bar.closeTime!==bar.openTime+DAY-1)throw Error('Daily session boundary unavailable');
  const start=periodStart(bar.openTime,tf);if(!groups.has(start))groups.set(start,[]);groups.get(start).push(bar);
 }
 const candles=[],incomplete=[];
 for(const [start,chunk] of groups){
  const end=periodEnd(start,tf),expected=(end-start)/DAY;
  if(end>asOf||chunk.length!==expected||chunk.some((b,i)=>b.openTime!==start+i*DAY||b.isOpen===true||b.partial===true)){incomplete.push({start,expected,available:chunk.length});continue;}
  const type=chunk[0].volumeType??null,compatible=chunk.every(b=>b.volume!==null&&(b.volumeType??null)===type)&&type!=='local-observation';
  const volume=compatible?chunk.reduce((sum,b)=>sum+b.volume,0):null;
  const identity=source.provider?{provider:source.provider,instrument:source.instrument,providerSymbol:source.providerSymbol,symbol:source.symbol,contract:source.contract,priceBasis:source.priceBasis,resolution:tf,timeframe:tf==='W'?'W1':'MN1',isOpen:false,completion:'closed',volumeType:compatible?type??'unknown':'unknown',tickVolume:compatible&&type==='tick'?chunk.reduce((sum,b)=>sum+b.tickVolume,0):null,actualVolume:compatible&&type==='actual'?chunk.reduce((sum,b)=>sum+b.actualVolume,0):null,sourceProvenance:source.sourceProvenance??'daily-history',aggregationProvenance:'complete-UTC-24x7-daily'}:{};
  candles.push({openTime:start,closeTime:end-1,open:chunk[0].open,high:Math.max(...chunk.map(b=>b.high)),low:Math.min(...chunk.map(b=>b.low)),close:chunk.at(-1).close,volume,...identity});
 }
 return {candles,incomplete};
}
