// Private host-side SQLite archive. No public endpoint, no credentials, no browser imports.
// Actual provider storage is fail-closed through the authoritative registry. Fixtures are a separate explicit factory.
import {DatabaseSync,backup} from 'node:sqlite';
import {existsSync,statSync,lstatSync,chmodSync,statfsSync,openSync,closeSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {requireEligible} from './provider-registry.mjs';
import '../../advanced-chart-preview/biquote-core.js';
const B=globalThis.PSPBiquoteCore,M=globalThis.PSPMarketData;
export const targets=Object.freeze({'1':12000,'5':12000,'15':12000,'30':12000,'60':12000,'240':12000,D:5000,W:1000,M:500});
export const priority=Object.freeze(['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','BTCUSD','ETHUSD']);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const bounded=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function context(c){
 if(!c||typeof c.provider!=='string'||! /^[a-z][a-z0-9-]{1,63}$/.test(c.provider)||! /^[A-Z0-9:._-]{1,80}$/.test(c.instrument)||! /^[A-Z0-9._/-]{1,80}$/.test(c.providerSymbol)||!Object.hasOwn(targets,c.resolution)||!['provider-ohlc','midpoint','bid','ask','last-traded','indicative','midpoint-derived','unknown'].includes(c.priceBasis)||typeof c.contract!=='string'||!c.contract||c.contract.length>128)throw Error('Invalid archive context');
 return Object.freeze({...c});
}
export function archiveKey(c){c=context(c);return JSON.stringify([c.provider,c.instrument,c.providerSymbol,c.contract,c.resolution,c.priceBasis,c.session??null]);}
function boundary(c,row){
 const width=M.WIDTH[M.TF[c.resolution]];
 if(width)return row.openTime%width===0&&row.closeTime===row.openTime+width-1;
 // Calendar rules here only for verified UTC fixture/native calendars. Other sessions require a reviewed boundary validator.
 if(c.session!=='UTC-24x7')return false;
 const d=new Date(row.openTime),mid=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());
 return row.openTime===mid&&(c.resolution==='W'?d.getUTCDay()===1&&row.closeTime===mid+604800000-1:d.getUTCDate()===1&&row.closeTime===Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)-1);
}
function normalize(raw,c,at){
 if(raw?.provider!==c.provider||raw.instrument!==c.instrument||raw.providerSymbol!==c.providerSymbol||raw.priceBasis!==c.priceBasis||raw.resolution!==c.resolution||raw.contract!==c.contract)throw Error('Invalid provider candle identity');
 let row;try{row=M.candle(raw,c,{now:at,alignment:'provider',futureToleranceMs:0});}catch(e){throw Error('Invalid provider candle: '+e.message,{cause:e});}
 if(!boundary(c,row)||row.openTime<0||row.openTime>at||!row.isOpen&&row.closeTime>=at||row.partial||row.volumeType==='local-observation')throw Error('Invalid provider candle');
 return {...row,contract:c.contract,assetClass:c.assetClass??null,session:c.session??null,sourceProvenance:raw.sourceProvenance??c.sourceProvenance??'provider-history',aggregationProvenance:raw.aggregationProvenance??null};
}
function securePath(filename){
 if(filename===':memory:')return filename;
 const path=resolve(filename),dir=dirname(path);
 if(!existsSync(dir)||!statSync(dir).isDirectory()||(statSync(dir).mode&0o077)!==0)throw Error('Private archive directory (0700) required');
 if(existsSync(path)){if(!lstatSync(path).isFile()||lstatSync(path).isSymbolicLink()||(statSync(path).mode&0o077)!==0)throw Error('Private archive file (0600) required');}
 else{const fd=openSync(path,'wx',0o600);closeSync(fd);}
 return path;
}
function openArchive({filename,series,readPage,authorize,now=Date.now,maxBytes=256*1024*1024,reserveBytes=32*1024*1024,maxPages=8,maxPending=8,maxConcurrent=2,ttlMs=30000,clockBudget=()=>null,requestTimeoutMs=10000,fixture=false}){
 if(typeof readPage!=='function'||!Array.isArray(series)||!series.length||series.length>256||!bounded(maxBytes,65536,2**31)||!bounded(reserveBytes,0,2**31)||!bounded(maxPages,1,32)||!bounded(maxPending,1,32)||!bounded(maxConcurrent,1,2)||!bounded(ttlMs,0,120000)||!bounded(requestTimeoutMs,10,30000))throw Error('Invalid archive configuration');
 const definitions=new Map();
 for(const input of series){const c=context(input),key=archiveKey(c),target=input.target??targets[c.resolution],retention=input.retention??target,pageSize=input.pageSize??500;if(!bounded(target,1,12000)||!bounded(retention,target,12000)||!bounded(pageSize,1,1000)||definitions.has(key))throw Error('Invalid retention configuration');authorize(c);definitions.set(key,Object.freeze({...c,target,retention,pageSize,pagination:input.pagination===true}));}
 const path=securePath(filename),db=new DatabaseSync(path),pending=new Map(),queue=[],current=new Map(),freshness=new Map(),controllers=new Set(),transport=new Set();let closed=false,active=0,blockedUntil=0;
 try{
  db.exec('PRAGMA busy_timeout=2500; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  const ver=db.prepare('PRAGMA user_version').get().user_version;if(ver>2)throw Error('Unsupported archive schema version');
  // Legacy rows lack complete identity and retention authorization. Keep them untouched for explicit migration review.
  const legacy=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='candles'").get();
  if(legacy&&db.prepare('SELECT COUNT(*) AS n FROM candles').get().n>0)throw Error('Legacy archive contains unverified records; migration review required');
  db.exec('BEGIN IMMEDIATE');
  try{db.exec("CREATE TABLE IF NOT EXISTS archive_series (key TEXT PRIMARY KEY, context TEXT NOT NULL, target INTEGER NOT NULL, retention INTEGER NOT NULL, last_attempt INTEGER, last_success INTEGER, state TEXT NOT NULL DEFAULT 'pending-backfill', cursor TEXT, retry_at INTEGER, detail TEXT, revision INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS archive_candles (series_key TEXT NOT NULL REFERENCES archive_series(key), open_time INTEGER NOT NULL, close_time INTEGER NOT NULL, open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL, volume REAL, tick_volume REAL, actual_volume REAL, volume_type TEXT NOT NULL, completion TEXT NOT NULL CHECK(completion='closed'), source_provenance TEXT NOT NULL, aggregation_provenance TEXT, quality TEXT NOT NULL, payload TEXT NOT NULL, synced_at INTEGER NOT NULL, data_hash TEXT NOT NULL, PRIMARY KEY(series_key,open_time)) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS archive_corrections (series_key TEXT NOT NULL, open_time INTEGER NOT NULL, corrected_at INTEGER NOT NULL, previous_hash TEXT NOT NULL, new_hash TEXT NOT NULL, reason TEXT NOT NULL, PRIMARY KEY(series_key,open_time,corrected_at,new_hash)) WITHOUT ROWID; CREATE INDEX IF NOT EXISTS archive_sync_state ON archive_series(state,retry_at); PRAGMA user_version=2;");db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
  const pageSize=db.prepare('PRAGMA page_size').get().page_size;db.exec('PRAGMA max_page_count='+Math.floor(maxBytes/pageSize)+'; PRAGMA journal_size_limit='+Math.floor(maxBytes/4));
  const insertSeries=db.prepare('INSERT INTO archive_series(key,context,target,retention) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET target=excluded.target,retention=excluded.retention');
  for(const [k,c] of definitions)insertSeries.run(k,JSON.stringify(c),c.target,c.retention);
  db.exec("UPDATE archive_series SET state='recovery-required' WHERE state='synchronizing'");
 }catch(e){db.close();throw e;}
 const select=db.prepare('SELECT payload FROM archive_candles WHERE series_key=? AND open_time>=? AND open_time<? ORDER BY open_time DESC LIMIT ?');
 const countStmt=db.prepare('SELECT COUNT(*) AS n, MIN(open_time) AS first, MAX(close_time) AS last, MAX(open_time) AS latest FROM archive_candles WHERE series_key=?');
 const gapsStmt=db.prepare('SELECT previous_end AS after,open_time AS before FROM (SELECT open_time,LAG(close_time) OVER(ORDER BY open_time) AS previous_end FROM archive_candles WHERE series_key=?) WHERE previous_end IS NOT NULL AND open_time>previous_end+1 ORDER BY open_time LIMIT 1001');
 const stateStmt=db.prepare('SELECT * FROM archive_series WHERE key=?');
 const existing=db.prepare('SELECT data_hash,synced_at FROM archive_candles WHERE series_key=? AND open_time=?');
 const write=db.prepare('INSERT INTO archive_candles VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(series_key,open_time) DO UPDATE SET close_time=excluded.close_time,open=excluded.open,high=excluded.high,low=excluded.low,close=excluded.close,volume=excluded.volume,tick_volume=excluded.tick_volume,actual_volume=excluded.actual_volume,volume_type=excluded.volume_type,source_provenance=excluded.source_provenance,aggregation_provenance=excluded.aggregation_provenance,quality=excluded.quality,payload=excluded.payload,synced_at=excluded.synced_at,data_hash=excluded.data_hash');
 const correction=db.prepare('INSERT OR IGNORE INTO archive_corrections VALUES(?,?,?,?,?,?)');
 const trim=db.prepare('DELETE FROM archive_candles WHERE series_key=? AND open_time<(SELECT MIN(open_time) FROM (SELECT open_time FROM archive_candles WHERE series_key=? ORDER BY open_time DESC LIMIT ?))');
 const progress=db.prepare('UPDATE archive_series SET state=?,last_attempt=?,last_success=COALESCE(?,last_success),cursor=?,retry_at=?,detail=?,revision=revision+? WHERE key=?');
 function get(c){if(closed)throw Error('Archive closed');const key=typeof c==='string'?c:archiveKey(c),d=definitions.get(key);if(!d)throw Error('Archive context unavailable');authorize(d);return [key,d];}
 function disk(){if(path===':memory:')return {databaseBytes:db.prepare('PRAGMA page_count').get().page_count*db.prepare('PRAGMA page_size').get().page_size,walBytes:0,freeBytes:null};const size=p=>existsSync(p)?statSync(p).size:0;const fs=statfsSync(dirname(path));return {databaseBytes:size(path),walBytes:size(path+'-wal'),freeBytes:fs.bavail*fs.bsize};}
 function capacity(n){const d=disk(),budget=clockBudget()??d.freeBytes;if(d.databaseBytes+d.walBytes+n*2048>maxBytes||budget!==null&&budget<reserveBytes+n*2048)throw Error('storage-constrained');}
 function load(c,limit=500,{includeOpen=true,from=0,before=Number.MAX_SAFE_INTEGER}={}){
  const [k]=get(c);if(!bounded(limit,1,12000)||!bounded(from,0,Number.MAX_SAFE_INTEGER)||!bounded(before,1,Number.MAX_SAFE_INTEGER)||from>=before)throw Error('Invalid archive depth/range');
  const rows=select.all(k,from,before,limit).reverse().map(r=>JSON.parse(r.payload)),open=current.get(k);
  if(includeOpen&&open&&open.openTime>=from&&open.openTime<before&&(!rows.length||open.openTime>rows.at(-1).closeTime)&&open.closeTime>=now())rows.push({...open});
  return rows.slice(-limit);
 }
 function gapRecords(k,d){return gapsStmt.all(k).map(g=>{const closure=fixture&&Array.isArray(d.closures)?d.closures.find(x=>x.from<=g.after+1&&x.to>=g.before&&['scheduled-market-closure','holiday','maintenance'].includes(x.status)):null;return {...g,status:closure?.status??'unclassified-session-gap'};});}
 function coverage(c){
  const [k,d]=get(c),v=countStmt.get(k),s=stateStmt.get(k),gaps=gapRecords(k,d);
  const available=v.n,complete=available,shortfall=Math.max(0,d.target-complete);
  return {provider:d.provider,instrument:d.instrument,resolution:d.resolution,target:d.target,retention:d.retention,available,complete,incomplete:current.has(k)?1:0,first:v.first,last:v.last,latest:v.latest,shortfall,possibleGaps:gaps.filter(g=>g.status==='unclassified-session-gap').length,scheduledClosures:gaps.filter(g=>g.status!=='unclassified-session-gap').length,gaps:gaps.slice(0,1000),gapsTruncated:gaps.length>1000,lastSync:s.last_success,lastAttempt:s.last_attempt,stale:!freshness.has(k)||now()-freshness.get(k)>120000,state:s.state,revision:s.revision,detail:s.detail,retryAt:s.retry_at,permission:fixture?'isolated-fixture-only':'authorized',cursor:s.cursor};
 }
 function store(k,d,rows,at){
  authorize(d);if(!fixture&&rows.some(r=>r.aggregationProvenance))requireEligible(d.provider,{use:'derived',instrument:d.instrument});capacity(rows.length);let changed=0;db.exec('BEGIN IMMEDIATE');
  try{for(const row of rows){if(row.isOpen)continue;const dataHash=hash(row),old=existing.get(k,row.openTime);if(old&&(old.data_hash===dataHash||old.synced_at>at))continue;
    if(old)correction.run(k,row.openTime,at,old.data_hash,dataHash,'provider-history-revision');
    const payload=old?{...row,correctionProvenance:'provider-history-revision',correctedAt:at}:row;
    write.run(k,row.openTime,row.closeTime,row.open,row.high,row.low,row.close,row.volume??null,row.tickVolume??null,row.actualVolume??null,row.volumeType,'closed',row.sourceProvenance,row.aggregationProvenance??null,JSON.stringify(row.qualityFlags??[]),JSON.stringify(payload),at,dataHash);changed++;
   }
   trim.run(k,k,d.retention);db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return changed;
 }
 function failState(e){return /storage-constrained|SQLITE_FULL/.test(e.message)?'storage-constrained':/permission|ineligible/i.test(e.message)?'awaiting-permission':e.name==='AbortError'?'recovery-required':'recovery-required';}
 async function execute(k,d,signal,force,range){
  if(signal.aborted||closed)throw Error('History cancelled');authorize(d);
  const at=now(),s=stateStmt.get(k);if(at<Math.max(blockedUntil,s.retry_at??0))throw Error('Provider cooldown');
  if(!force&&freshness.has(k)&&at-freshness.get(k)<ttlMs)return coverage(k);
  progress.run('synchronizing',at,null,s.cursor,null,null,0,k);
  let cursor=!range&&['recovery-required','partial-coverage','storage-constrained'].includes(s.state)?s.cursor:null,seen=new Set(),changed=0,exhausted=false;
  try{
   for(let page=0;page<maxPages;page++){
    if(signal.aborted||closed)throw Error('History cancelled');authorize(d);const v=countStmt.get(k);
    // A provider without documented pagination receives only its existing latest-window request.
    const gap=d.pagination?gapRecords(k,d).find(g=>g.status==='unclassified-session-gap'):null;
    const requestedRange=range&&!cursor&&page===0;const recoveringGap=!requestedRange&&gap&&!cursor&&page===0;
    const backfill=!cursor&&!recoveringGap&&(s.state==='partial-coverage'||page>0)&&v.n<d.target;
    const request={context:d,limit:d.pageSize,...(d.pagination?{cursor,after:!cursor&&!backfill&&!recoveringGap&&!requestedRange&&page===0?v.latest:null,before:requestedRange?range.before:recoveringGap?gap.before:backfill?v.first:null,from:requestedRange?(range.from??null):recoveringGap?gap.after+1:null}: {})};
    if(transport.size>=maxConcurrent)throw Error('Provider request still draining');
    const timeout=AbortSignal.timeout(requestTimeoutMs),pageSignal=AbortSignal.any([signal,timeout]);request.signal=pageSignal;
    let work;try{work=Promise.resolve(readPage(request));}catch(e){work=Promise.reject(e);}transport.add(work);void work.then(()=>transport.delete(work),()=>transport.delete(work));
    let cancel;const aborted=new Promise((_,reject)=>{cancel=()=>reject(pageSignal.reason??Error('History cancelled'));pageSignal.addEventListener('abort',cancel,{once:true});if(pageSignal.aborted)cancel();});
    let reply;try{reply=await Promise.race([work,aborted]);}finally{pageSignal.removeEventListener('abort',cancel);}if(signal.aborted||closed)throw Error('History cancelled');authorize(d);
    if(!reply||!Array.isArray(reply.rows)||reply.rows.length>d.pageSize+1)throw Error('Invalid provider history');
    const rows=reply.rows.map(row=>normalize(row,d,now())).sort((a,b)=>a.openTime-b.openTime);
    if(rows.some((r,i)=>i&&r.openTime<=rows[i-1].closeTime)||rows.some((r,i)=>r.isOpen&&i!==rows.length-1))throw Error('Invalid provider history ordering');
    if(!rows.length){exhausted=reply.exhausted===true;break;}
    const fingerprint=hash(rows);if(seen.has(fingerprint)){exhausted=false;break;}seen.add(fingerprint);
    changed+=store(k,d,rows,at);if(rows.at(-1).isOpen)current.set(k,rows.at(-1));else current.delete(k);
    cursor=d.pagination&&typeof reply.cursor==='string'&&reply.cursor.length<=256?reply.cursor:null;
    exhausted=reply.exhausted===true;
    progress.run('synchronizing',at,null,cursor,null,null,0,k);
    if(!d.pagination||exhausted||!cursor||countStmt.get(k).n>=d.target)break;
   }
   const n=countStmt.get(k).n,hasGap=gapRecords(k,d).some(g=>g.status==='unclassified-session-gap'),st=n>=d.target?(hasGap?'gap-detected':'target-achieved'):exhausted?'provider-history-exhausted':'partial-coverage';
   progress.run(st,at,now(),cursor,null,null,changed?1:0,k);freshness.set(k,now());return coverage(k);
  }catch(e){const retry=e.status===429||e.status===503?Math.max(now()+1000,e.retryAt??now()+60000):now()+1000;if(e.status===429||e.status===503)blockedUntil=Math.max(blockedUntil,retry);
   if(!closed)progress.run(failState(e),at,null,cursor,retry,String(e.message).slice(0,160),changed?1:0,k);throw e;
  }
 }
 function drain(){while(!closed&&active<maxConcurrent&&queue.length){const job=queue.shift();active++;const ac=job.ac;controllers.add(ac);const finish=()=>{active--;controllers.delete(ac);pending.delete(job.k);drain();};void execute(job.k,job.d,ac.signal,job.force,job.range).then(v=>{finish();job.resolve(v);},e=>{finish();job.reject(e);});}}
 function synchronize(c,{signal,force=false,range=null}={}){
  const [k,d]=get(c);if(range&&(!d.pagination||!bounded(range.before,1,Number.MAX_SAFE_INTEGER)||range.from!=null&&(!bounded(range.from,0,Number.MAX_SAFE_INTEGER)||range.from>=range.before)))return Promise.reject(Error('Historical range unsupported'));if(signal?.aborted)return Promise.reject(Error('History cancelled'));let job=pending.get(k);
  if(!job){if(pending.size>=maxPending)return Promise.reject(Error('Archive synchronization busy'));const ac=new AbortController();let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});job={k,d,ac,promise,resolve,reject,force,range};pending.set(k,job);queue.push(job);queue.sort((a,b)=>(priority.indexOf(a.d.providerSymbol)<0?999:priority.indexOf(a.d.providerSymbol))-(priority.indexOf(b.d.providerSymbol)<0?999:priority.indexOf(b.d.providerSymbol)));drain();}
  if(!signal)return job.promise;
  // Caller cancellation never cancels another consumer's shared job. All jobs remain bounded and cancellable at shutdown.
  return new Promise((resolve,reject)=>{const abort=()=>reject(Error('History cancelled'));signal.addEventListener('abort',abort,{once:true});job.promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));});
 }
 async function backupTo(destination){if(closed||path===':memory:'||pending.size)throw Error('Archive backup unavailable');for(const d of definitions.values())authorize(d);const dest=securePath(destination);if(dest===path||statSync(dest).size!==0)throw Error('Backup destination must be new');await backup(db,dest);chmodSync(dest,0o600);const check=new DatabaseSync(dest,{readOnly:true});try{if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Backup integrity failure');return {bytes:statSync(dest).size,records:check.prepare('SELECT COUNT(*) AS n FROM archive_candles').get().n};}finally{check.close();}}
 function metrics(){const d=disk();return {...d,records:db.prepare('SELECT COUNT(*) AS n FROM archive_candles').get().n,corrections:db.prepare('SELECT COUNT(*) AS n FROM archive_corrections').get().n,schemaVersion:db.prepare('PRAGMA user_version').get().user_version,active,pending:pending.size,drainingRequests:transport.size};}
 async function close(){if(closed)return;closed=true;for(const job of pending.values())job.ac.abort();for(const job of queue.splice(0))job.reject(Error('History cancelled'));await Promise.allSettled([...pending.values()].map(j=>j.promise));pending.clear();current.clear();freshness.clear();db.close();}
 return Object.freeze({load,coverage,synchronize,backupTo,metrics,close,contexts:()=>[...definitions.values()]});
}
export function createHistoryArchive(options={}){
 if(options.approved!==true||!Array.isArray(options.series))throw Error('Historical retention permission required');
 // No caller-controlled approval can override the frozen server registry.
 const authorize=c=>{for(const use of ['history','storage','cache','display'])requireEligible(c.provider,{use,instrument:c.instrument,historyBars:c.pageSize??1});};
 for(const c of options.series)authorize(c);
 return openArchive({...options,authorize,fixture:false});
}
export function createFixtureArchive(options={}){
 const authorize=c=>{if(!c.provider.startsWith('fixture-'))throw Error('Fixture archive cannot retain real provider data');if(options.permission?.()===false)throw Error('Fixture permission expired');};
 return openArchive({...options,authorize,fixture:true});
}
// Compatibility facade for the original three controlled archive tests; no global fetch fallback.
export function createFixtureHistoryArchive({filename,approved=false,retention=12000,symbols=['BTCUSD'],fetcher,now=Date.now}){
 if(!approved||typeof fetcher!=='function')throw Error('Historical retention permission required');
 const series=symbols.flatMap(symbol=>Object.entries(B.intervals).map(([resolution,interval])=>({provider:'fixture-biquote',instrument:'FIXTURE:'+symbol,providerSymbol:symbol,contract:'fixture-only',resolution,priceBasis:'provider-ohlc',target:retention,retention,pageSize:B.historyCaps[interval],session:'UTC-24x7'})));
 const archive=createFixtureArchive({filename,series,now,readPage:async({context:c,signal,limit})=>{
  const response=await fetcher('fixture://biquote/api/'+encodeURIComponent(c.providerSymbol)+'/ohlc?'+new URLSearchParams({interval:B.intervals[c.resolution],limit:String(limit)}),{signal,redirect:'error',credentials:'omit',cache:'no-store'});
  if(!response.ok){const e=Error(response.status===429||response.status===503?'Provider cooldown':'Provider history unavailable');e.status=response.status;e.retryAt=now()+Math.max(1000,Number(response.headers.get('Retry-After')??60)*1000);throw e;}
  const data=await response.json();if(data.symbol!==c.providerSymbol||data.interval!==B.intervals[c.resolution]||!Array.isArray(data.bars)||!data.bars.length)throw Error('Unexpected provider history');
  return {rows:data.bars.map(raw=>{if(typeof raw.isOpen!=='boolean'||!Number.isFinite(raw.tickVolume))throw Error('Invalid provider candle');return {...B.bar(raw,B.intervals[c.resolution]),...c,symbol:c.providerSymbol};})};
 }});
 const ctx=(symbol,tf)=>{const c=series.find(x=>x.providerSymbol===symbol&&x.resolution===tf);if(!c)throw Error('Archive context unavailable');return c;};
 return {load:(s,t,n=retention,o)=>archive.load(ctx(s,t),n,o),coverage:(s,t)=>archive.coverage(ctx(s,t)),synchronize:(s,t)=>archive.synchronize(ctx(s,t)),close:archive.close};
}
