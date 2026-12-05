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
export function aggregateCompleteDaily(rows,tf,{symbolInfo,allowDerived=false,asOf,verifiedCalendar=null}={}){
 if(verifiedCalendar)return aggregateSessionDaily(rows,tf,{symbolInfo,allowDerived,asOf,verifiedCalendar});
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

// Host-supplied, independently verified period/session boundaries, not inferred trading calendars.
// Expected entries include exact source-day open/close (DST, holidays and weekend closures may differ).
export function aggregateSessionDaily(rows,tf,{symbolInfo,allowDerived=false,asOf,verifiedCalendar}={}){
 if(!allowDerived||!['W','M'].includes(tf)||!Number.isSafeInteger(asOf)||!symbolInfo?.timezone||!Array.isArray(verifiedCalendar)||!verifiedCalendar.length||verifiedCalendar.length>2000)throw Error('Verified session calendar required');
 const checked=validateSnapshotBars(rows.map(r=>({...r,volume:r.volume??0}))),source=rows[0],byStart=new Map();
 if(rows.some(r=>['provider','instrument','providerSymbol','priceBasis','contract'].some(k=>r[k]!==source[k])))throw Error('Incompatible daily history identity');
 checked.forEach((r,i)=>byStart.set(r.openTime,{...rows[i],...r,volume:rows[i].volume??null}));
 const candles=[],incomplete=[];let previousEnd=-1;
 for(const period of verifiedCalendar){
  if(period.timeframe!==tf||!Number.isSafeInteger(period.start)||!Number.isSafeInteger(period.end)||period.start<=previousEnd||period.end<=period.start||!Array.isArray(period.days)||!period.days.length||period.days.length>32)throw Error('Invalid verified calendar period');
  previousEnd=period.end-1;let prior=period.start-1;const chunk=[];
  for(const day of period.days){if(!Number.isSafeInteger(day.openTime)||!Number.isSafeInteger(day.closeTime)||day.openTime<=prior||day.openTime<period.start||day.closeTime<day.openTime||day.closeTime>=period.end)throw Error('Invalid verified daily session');prior=day.closeTime;const r=byStart.get(day.openTime);if(r&&r.closeTime===day.closeTime&&!r.isOpen&&!r.partial)chunk.push(r);}
  if(period.end>asOf||chunk.length!==period.days.length){incomplete.push({start:period.start,expected:period.days.length,available:chunk.length});continue;}
  const type=chunk[0].volumeType??null,compatible=chunk.every(r=>r.volume!=null&&(r.volumeType??null)===type)&&type!=='local-observation';
  candles.push({provider:source.provider,instrument:source.instrument,providerSymbol:source.providerSymbol,symbol:source.symbol,contract:source.contract,priceBasis:source.priceBasis,resolution:tf,timeframe:tf==='W'?'W1':'MN1',openTime:period.start,closeTime:period.end-1,open:chunk[0].open,high:Math.max(...chunk.map(r=>r.high)),low:Math.min(...chunk.map(r=>r.low)),close:chunk.at(-1).close,volume:compatible?chunk.reduce((s,r)=>s+r.volume,0):null,volumeType:compatible?type??'unknown':'unknown',tickVolume:compatible&&type==='tick'?chunk.reduce((s,r)=>s+r.tickVolume,0):null,actualVolume:compatible&&type==='actual'?chunk.reduce((s,r)=>s+r.actualVolume,0):null,isOpen:false,completion:'closed',sourceProvenance:source.sourceProvenance??'daily-history',aggregationProvenance:'verified-session-calendar-daily'});
 }
 return {candles,incomplete};
}
