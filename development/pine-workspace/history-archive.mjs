// Private host-side archive. Only direct Biquote REST data may populate it.
// Not an archive download endpoint. No client candles, account IDs, or private scripts stored.
import {DatabaseSync} from 'node:sqlite';
const caps=Object.freeze({'1':300,'5':288,'15':192,'30':192,'60':168,'240':180,D:500});
const intervals=Object.freeze({'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h',D:'1d'});
const widths={'1':60000,'5':300000,'15':900000,'30':1800000,'60':3600000,'240':14400000,D:86400000};
export function createHistoryArchive({filename,approved=false,retention=12000,symbols=['XAUUSD','EURUSD','GBPUSD','USDJPY','XAGUSD','BTCUSD'],fetcher=fetch,now=Date.now}){
 if(!approved)throw Error('Historical retention permission required');
 if(!Number.isInteger(retention)||retention<1||retention>12000||!Array.isArray(symbols)||!symbols.length||symbols.length>12||symbols.some(s=>!/^[A-Z0-9._-]{1,32}$/.test(s)))throw Error('Invalid archive configuration');
 const allowed=new Set(symbols),db=new DatabaseSync(filename),pending=new Map(),current=new Map(),freshness=new Map();let closed=false,blockedUntil=0;
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA max_page_count=65536; CREATE TABLE IF NOT EXISTS candles(symbol TEXT NOT NULL, resolution TEXT NOT NULL, openTime INTEGER NOT NULL, closeTime INTEGER NOT NULL, open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL, volume REAL NOT NULL, provenance TEXT NOT NULL CHECK(provenance='biquote-rest'), PRIMARY KEY(symbol,resolution,openTime)) WITHOUT ROWID;");
 const upsert=db.prepare("INSERT INTO candles VALUES(?,?,?,?,?,?,?,?,?, 'biquote-rest') ON CONFLICT(symbol,resolution,openTime) DO UPDATE SET closeTime=excluded.closeTime,open=excluded.open,high=excluded.high,low=excluded.low,close=excluded.close,volume=excluded.volume");
 const trim=db.prepare("DELETE FROM candles WHERE symbol=? AND resolution=? AND openTime < (SELECT MIN(openTime) FROM (SELECT openTime FROM candles WHERE symbol=? AND resolution=? ORDER BY openTime DESC LIMIT ?))");
 const select=db.prepare("SELECT openTime,closeTime,open,high,low,close,volume FROM candles WHERE symbol=? AND resolution=? ORDER BY openTime DESC LIMIT ?");
 function key(symbol,tf){if(closed||!allowed.has(symbol)||!Object.hasOwn(caps,tf))throw Error('Archive context unavailable');return symbol+'/'+tf;}
 function normalize(row,tf,clock){
  if(!row||typeof row.isOpen!=='boolean'||typeof row.openTime!=='string')throw Error('Invalid provider candle');
  const openTime=Date.parse(row.openTime),closeTime=openTime+widths[tf]-1,{open,high,low,close,tickVolume:volume}=row;
  if(!Number.isSafeInteger(openTime)||openTime<0||openTime>clock||![open,high,low,close,volume].every(Number.isFinite)||low<=0||low>Math.min(open,close)||high<Math.max(open,close)||volume<0||(!row.isOpen&&closeTime>=clock))throw Error('Invalid provider candle');
  return {openTime,closeTime,open,high,low,close,volume,isOpen:row.isOpen};
 }
 async function synchronize(symbol,tf){
  const k=key(symbol,tf);if(pending.has(k))return pending.get(k);
  if(now()<blockedUntil)throw Error('Provider cooldown');
  const last=freshness.get(k);if(last!==undefined&&now()-last<30000)return coverage(symbol,tf);
  if(pending.size>=2)throw Error('Archive synchronization busy');
  const task=(async()=>{
   const response=await fetcher('https://biquote.io/api/'+encodeURIComponent(symbol)+'/ohlc?'+new URLSearchParams({interval:intervals[tf],limit:String(caps[tf])}),{signal:AbortSignal.timeout(10000),redirect:'error',credentials:'omit',cache:'no-store'});
   if(response.status===429||response.status===503){const retry=response.headers.get('Retry-After');const seconds=Number(retry);const delay=retry===null?60000:Number.isFinite(seconds)?Math.max(1000,seconds*1000):Math.max(1000,Date.parse(retry)-now()||60000);blockedUntil=Math.max(blockedUntil,now()+delay);throw Error('Provider cooldown');}
   if(!response.ok)throw Error('Provider history unavailable');
   const data=await response.json(),clock=now();
   if(data.symbol!==symbol||data.interval!==intervals[tf]||!Array.isArray(data.bars)||!data.bars.length||data.bars.length>caps[tf]+1)throw Error('Unexpected provider history');
   const rows=data.bars.map(r=>normalize(r,tf,clock)).sort((a,b)=>a.openTime-b.openTime);
   if(rows.some((r,i)=>i&&r.openTime<=rows[i-1].closeTime)||rows.filter(r=>r.isOpen).length>1||rows.some((r,i)=>r.isOpen&&i!==rows.length-1))throw Error('Invalid provider history ordering');
   key(symbol,tf);
   db.exec('BEGIN IMMEDIATE');try{for(const r of rows.filter(x=>!x.isOpen))upsert.run(symbol,tf,r.openTime,r.closeTime,r.open,r.high,r.low,r.close,r.volume);trim.run(symbol,tf,symbol,tf,retention);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
   if(rows.at(-1).isOpen)current.set(k,rows.at(-1));else current.delete(k);
   freshness.set(k,clock);return coverage(symbol,tf);
  })();
  pending.set(k,task);try{return await task;}finally{if(pending.get(k)===task)pending.delete(k);}
 }
 function load(symbol,tf,limit=retention,{includeOpen=true}={}){
  const k=key(symbol,tf);if(!Number.isInteger(limit)||limit<1||limit>12000)throw Error('Invalid archive depth');
  const rows=select.all(symbol,tf,limit).reverse().map(r=>({...r,isOpen:false}));
  const open=current.get(k);if(includeOpen&&open&&(!rows.length||open.openTime>rows.at(-1).closeTime)&&open.closeTime>=now())rows.push({...open});
  return rows.slice(-limit);
 }
 function coverage(symbol,tf){
  const k=key(symbol,tf),rows=load(symbol,tf,retention,{includeOpen:false});let gaps=0;
  for(let i=1;i<rows.length;i++)if(rows[i].openTime>rows[i-1].closeTime+1)gaps++;
  return {provider:'biquote',available:rows.length,first:rows[0]?.openTime??null,last:rows.at(-1)?.closeTime??null,possibleGaps:gaps,lastSync:freshness.get(k)??null,stale:!freshness.has(k)||now()-freshness.get(k)>120000};
 }
 function close(){closed=true;current.clear();freshness.clear();db.close();}
 return {synchronize,load,coverage,close};
}
