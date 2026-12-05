// Offline, caller-supplied candle snapshot. No network, credentials, or arbitrary symbols.
// Development-only provider: the host must validate data provenance, session alignment and depth.
const aliases=Object.freeze({'1':'1','1m':'1','5':'5','5m':'5','15':'15','15m':'15','30':'30','30m':'30','60':'60','1h':'60','240':'240','4h':'240','D':'D','1D':'D','1d':'D','W':'W','1W':'W','1w':'W','M':'M','1M':'M'});
function resolution(tf){if(typeof tf!=='string'||!Object.hasOwn(aliases,tf))throw Error('Unsupported snapshot timeframe');return aliases[tf];}
export function validateSnapshotBars(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>5000)throw Error('Invalid candle window');
 return rows.map((c,i)=>{
  if(!c||!Number.isSafeInteger(c.openTime)||!Number.isSafeInteger(c.closeTime)||c.openTime<0||c.closeTime<c.openTime||i&&c.openTime<=rows[i-1].closeTime||![c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)||c.low<=0||c.low>Math.min(c.open,c.close)||c.high<Math.max(c.open,c.close)||c.volume<0)throw Error('Invalid snapshot candle');
  return {openTime:c.openTime,closeTime:c.closeTime,open:c.open,high:c.high,low:c.low,close:c.close,volume:c.volume};
 });
}
export function createSnapshotProvider({symbol,chartResolution,candles,history={},symbolInfo}){
 if(typeof symbol!=='string'||!/^[A-Z0-9._-]{1,32}$/.test(symbol))throw Error('Invalid snapshot symbol');
 const chartTf=resolution(chartResolution),base=validateSnapshotBars(candles);
 if(!history||typeof history!=='object'||Array.isArray(history)||Object.keys(history).length>8)throw Error('Invalid snapshot history');
 const windows=new Map([[chartTf,base]]);let total=base.length;
 for(const [key,rows] of Object.entries(history)){
  const tf=resolution(key);if(windows.has(tf))throw Error('Duplicate snapshot timeframe');
  const bars=validateSnapshotBars(rows);total+=bars.length;
  if(total>18000)throw Error('Snapshot candle quota exceeded');
  windows.set(tf,bars);
 }
 if(!symbolInfo||typeof symbolInfo!=='object')throw Error('Explicit symbol metadata required');
 const {timezone,session,currency,type,mintick,pricescale,minmove,pointvalue}=symbolInfo;
 if(typeof timezone!=='string'||timezone.length>64||typeof session!=='string'||session.length>128||typeof currency!=='string'||! /^[A-Z]{3,8}$/.test(currency)||!['forex','crypto','stock','index','futures','cfd','commodity'].includes(type)||![mintick,pricescale,minmove,pointvalue].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid snapshot symbol metadata');
 try{new Intl.DateTimeFormat('en',{timeZone:timezone});}catch{throw Error('Invalid snapshot timezone');}
 const info={ticker:symbol,tickerid:symbol,prefix:'',root:symbol,description:symbol,timezone,session,currency,type,mintick,pricescale,minmove,pointvalue};
 let requests=0;
 function check(ticker){if(ticker!==symbol)throw Error('Snapshot symbol unavailable');if(++requests>128)throw Error('Snapshot request quota exceeded');}
 const provider={
  async getSymbolInfo(ticker){check(ticker);return {...info};},
  async getMarketData(ticker,tf,limit,sDate,eDate){
   check(ticker);const rows=windows.get(resolution(tf));if(!rows)throw Error('Snapshot timeframe unavailable');
   if(limit!=null&&(!Number.isInteger(limit)||limit<1||limit>5000))throw Error('Invalid snapshot request limit');
   if(sDate!=null&&!Number.isSafeInteger(sDate)||eDate!=null&&!Number.isSafeInteger(eDate)||sDate!=null&&eDate!=null&&sDate>eDate)throw Error('Invalid snapshot date window');
   const filtered=rows.filter(c=>(sDate==null||c.openTime>=sDate)&&(eDate==null||c.openTime<=eDate));
   if(!filtered.length)throw Error('Snapshot date window unavailable');
   return filtered.slice(limit==null?0:-limit).map(c=>({...c}));
  }
 };
 return {provider,chartTf,candles:base};
}
