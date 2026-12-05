(()=>{'use strict';
const status=document.getElementById('status'),error=document.getElementById('error'),price=document.getElementById('price'),symbol=document.getElementById('symbol'),resolution=document.getElementById('resolution');
try{
// Biquote public read-only feed. Never send user identity or indicator code to this service.
const intervals=Object.freeze({'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','D':'1d'});
const durations={'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000};
const historyCaps=Object.freeze({'1m':300,'5m':288,'15m':192,'30m':192,'1h':168,'4h':180,'1d':500});
const base='https://biquote.io';
function symbolName(symbol){if(typeof symbol!=='string'||! /^[A-Z0-9._-]{1,32}$/.test(symbol))throw new Error('Invalid symbol');return symbol;}
function timeframe(resolution){if(!Object.hasOwn(intervals,resolution))throw new Error('Unsupported timeframe');return intervals[resolution];}
function bar(row,interval){
 const openTime=parseProviderTime(row.openTime),{open,high,low,close}=row;
 const volume=row.tickVolume??row.volume;
 if(!Number.isSafeInteger(openTime)||![open,high,low,close,volume].every(Number.isFinite)||low<=0||low>Math.min(open,close,high)||high<Math.max(open,close,low)||volume<0)throw new Error('Invalid provider candle');
 return {openTime,closeTime:openTime+durations[interval]-1,open,high,low,close,volume,isOpen:row.isOpen===true};
}
// Provider's timestamp is ISO 8601 UTC; MT5 display field "time" has no timezone.
function parseProviderTime(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value))return NaN;
 return Date.parse(value);
}
function normalizeTick(row,symbol){
 if(!row||row.symbol!==symbol)return null;
 const {bid,ask}=row,timestamp=parseProviderTime(row.timestamp);
 const time=row.lastQuoteAt==null?timestamp:parseProviderTime(row.lastQuoteAt);
 if(![bid,ask,timestamp,time].every(Number.isFinite)||bid<=0||ask<bid)return null;
 const quoteAgeSeconds=typeof row.quoteAgeSeconds==='number'&&Number.isFinite(row.quoteAgeSeconds)&&row.quoteAgeSeconds>=0?row.quoteAgeSeconds:null;
 const marketState=typeof row.marketState==='string'?row.marketState.toLowerCase():null;
 return {symbol,time,bid,ask,mid:(bid+ask)/2,stale:row.stale===true,marketState,quoteAgeSeconds};
}
function isFreshQuote(q,now,maxAgeMs=15000){
 return Number.isFinite(q.time)&&q.time<=now+10000&&now-q.time<=maxAgeMs&&!q.stale&&(q.marketState===null||q.marketState==='open')&&(q.quoteAgeSeconds===null||q.quoteAgeSeconds*1000<=maxAgeMs);
}
function retryDelayMs(header,status,now){
 const fallback=status===429?60000:10000;
 if(header==null||String(header).trim()==='')return fallback;
 const raw=String(header).trim();
 const delay=/^\d+(?:\.\d+)?$/.test(raw)?Number(raw)*1000:Date.parse(raw)-now;
 return Number.isFinite(delay)?Math.max(1000,delay):fallback;
}
function restError(status,retryAt,message){
 const e=new Error(message||'Biquote request failed: '+status);e.status=status;e.retryAt=retryAt;return e;
}
function createBiquoteFeed({fetcher=fetch,signalR,clock=Date.now}={}){
 let blockedUntil=0,blockedStatus=0;
 async function json(path,signal){
  if(signal?.aborted)throw new Error('Cancelled');
  if(clock()<blockedUntil)throw restError(blockedStatus,blockedUntil,'Provider REST cooldown');
  const deadline=AbortSignal.timeout(10000);
  const res=await fetcher(base+path,{signal:signal?AbortSignal.any([signal,deadline]):deadline,credentials:'omit',cache:'no-store',redirect:'error'});
  if(!res.ok){
   if(res.status===429||res.status===503){blockedStatus=res.status;blockedUntil=Math.max(blockedUntil,clock()+retryDelayMs(res.headers?.get('Retry-After'),res.status,clock()));throw restError(res.status,blockedUntil);}
   throw restError(res.status,0);
  }
  return res.json();
 }
 async function latest(symbol,signal){symbolName(symbol);const tick=normalizeTick(await json('/api/'+encodeURIComponent(symbol),signal),symbol);if(!tick)throw new Error('Invalid latest tick');return tick;}
 async function active(signal){
  const rows=await json('/api/active',signal);
  if(!Array.isArray(rows))throw new Error('Invalid symbol catalogue');
  return rows.filter(x=>typeof x.name==='string'&&/^[A-Z0-9._-]{1,32}$/.test(x.name)).map(x=>({symbol:x.name,description:String(x.description||x.name),type:String(x.type||'')}));
 }
 async function candles(symbol,resolution,count=500,signal){
  symbolName(symbol);const interval=timeframe(resolution);
  if(!Number.isInteger(count)||count<1||count>1000)throw new Error('Invalid candle count');
  const data=await json('/api/'+encodeURIComponent(symbol)+'/ohlc?'+new URLSearchParams({interval,limit:String(Math.min(count,historyCaps[interval]))}),signal);
  if(data.symbol!==symbol||data.interval!==interval||!Array.isArray(data.bars))throw new Error('Unexpected history response');
  return normalizeHistory(data.bars,interval,Date.now());
 }
 async function subscribe(symbol,{resolution,onTick,onCandle=()=>{},onStatus=()=>{},onResync=()=>{},signal}){
  symbolName(symbol);if(!signalR)throw new Error('SignalR client unavailable');
  const connection=new signalR.HubConnectionBuilder().withUrl(base+'/hubs/tick',{withCredentials:false,timeout:8000}).build();
  let closed=false,last=-Infinity,timer,stopPromise;
  connection.serverTimeoutInMilliseconds=30000;
  function stop(){if(stopPromise)return stopPromise;closed=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);stopPromise=Promise.resolve().then(()=>connection.stop()).catch(()=>{});return stopPromise;}
  function abort(){void stop();}
  connection.on('ReceiveTick',raw=>{if(closed)return;const tick=normalizeTick(raw,symbol);if(!tick||tick.time<last)return;last=tick.time;onTick(tick);});
  
  const interval=resolution==null?null:timeframe(resolution);
  connection.on('ReceiveCandle',raw=>{
   if(closed||!interval||raw?.symbol!==symbol||raw.interval!==interval)return;
   try{const c=bar(raw,interval);if(c.closeTime>clock()+10000)return;onCandle({...c,isOpen:false,providerClosed:true});}catch(e){/* Malformed provider events are ignored. */}
  });
  connection.onclose(()=>{if(!closed)onStatus('disconnected');});
  signal?.addEventListener('abort',abort,{once:true});
  try{
   if(signal?.aborted)throw new Error('Cancelled');
   await Promise.race([(async()=>{await connection.start();if(closed)throw new Error('Cancelled');await connection.invoke('Subscribe',[symbol]);})(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Streaming timeout')),9000);})]);
   clearTimeout(timer);if(closed)throw new Error('Cancelled');onStatus('connected');
   // A failed optional candle subscription must not disable genuine tick streaming.
   if(interval)void connection.invoke('SubscribeCandles',[symbol],interval).catch(()=>{if(!closed)onStatus('candle-unavailable');});
  }catch(e){await stop();throw e;}
  return stop;
 }
 return {active,candles,subscribe,latest,restBlockedUntil:()=>blockedUntil};
}
// Provider history is a rolling window. Closed bars take precedence over open duplicates.
function normalizeHistory(raw,interval,now){
 const unique=new Map();let rejected=0;
 for(const row of raw){
  try{
   const c=bar(row,interval);
   if(c.openTime>now+10000)throw new Error('Future candle');
   const prior=unique.get(c.openTime);
   if(!prior||(prior.isOpen&&!c.isOpen)||(prior.isOpen===c.isOpen&&c.volume>=prior.volume))unique.set(c.openTime,c);
  }catch(e){rejected++;}
 }
 if(!unique.size||rejected>Math.max(2,raw.length*0.05))throw new Error('Invalid provider OHLC response');
 return [...unique.values()].sort((a,b)=>a.openTime-b.openTime);
}
// Merge rather than resetting the locally observed chart when REST history lags.
function reconcileHistory(previous,incoming,resolution){
 const byTime=new Map(previous.map(c=>[c.openTime,c]));
 for(const row of incoming){
  const local=byTime.get(row.openTime);
  if(local?.providerClosed)continue;
  if(!local||!row.isOpen){byTime.set(row.openTime,row);continue;}
  if(!local.isOpen){continue;}
  if(local.partial){
   byTime.set(row.openTime,{...row,high:Math.max(row.high,local.high),low:Math.min(row.low,local.low),close:local.close,volume:Math.max(row.volume,local.volume),partial:true});
  }else{byTime.set(row.openTime,row);}
 }
 return [...byTime.values()].sort((a,b)=>a.openTime-b.openTime).slice(-historyCaps[timeframe(resolution)]);
}
// Apply completed provider bars without erasing newer live ticks or fabricating missing windows.
function reconcileClosedCandle(previous,row,resolution){
 const width=durations[timeframe(resolution)];
 if(!row.providerClosed||row.isOpen||row.closeTime!==row.openTime+width-1)return previous;
 const byTime=new Map(previous.map(c=>[c.openTime,c]));
 byTime.set(row.openTime,row);
 return [...byTime.values()].sort((a,b)=>a.openTime-b.openTime).slice(-historyCaps[timeframe(resolution)]);
}
function historyHasGap(rows,resolution,quoteTime){
 if(!rows.length)return false;
 const width=durations[timeframe(resolution)],bucket=Math.floor(quoteTime/width)*width;
 const provider=rows.filter(c=>!c.partial);
 const last=provider.at(-1);
 return !last||bucket-last.openTime>width;
}
// Mid-price candle aggregation, no synthetic bars across gaps.
function applyTick(previous,tick,resolution){
 const interval=timeframe(resolution),width=durations[interval],openTime=Math.floor(tick.time/width)*width;
 if(previous&&(openTime<previous.openTime||(openTime===previous.openTime&&!previous.isOpen)))return previous;
 if(!previous||openTime>previous.openTime)return {openTime,closeTime:openTime+width-1,open:tick.mid,high:tick.mid,low:tick.mid,close:tick.mid,volume:1,isOpen:true,partial:true};
 return {...previous,high:Math.max(previous.high,tick.mid),low:Math.min(previous.low,tick.mid),close:tick.mid,volume:previous.volume+1,isOpen:true,partial:true};
}

// Controllable chart adapter. No market-data provider or script execution is embedded here.
const {createChart,CandlestickSeries,LineSeries}=window.LightweightCharts;
const palette=['#f59e0b','#38bdf8','#a78bfa','#22c55e','#f472b6'];
function createPineChart(root){
  const chart=createChart(root,{autoSize:true,localization:{locale:'en-US'},layout:{background:{color:'#ffffff'},textColor:'#131722',attributionLogo:false},grid:{vertLines:{color:'#f0f3fa'},horzLines:{color:'#f0f3fa'}},rightPriceScale:{borderColor:'#e0e3eb'},timeScale:{timeVisible:true,secondsVisible:false,borderColor:'#e0e3eb',rightOffset:8,barSpacing:8}});
  const candleSeries=chart.addSeries(CandlestickSeries,{upColor:'#089981',downColor:'#f23645',borderVisible:false,wickUpColor:'#089981',wickDownColor:'#f23645'});
  const active=new Set();
  let disposed=false;
  function normalize(row){
    const time=Math.floor(row.openTime/1000);
    const {open,high,low,close}=row;
    if(!Number.isSafeInteger(time)||![open,high,low,close].every(Number.isFinite)||high<Math.max(open,close,low)||low>Math.min(open,close))throw new Error('Invalid OHLC candle');
    return {time,open,high,low,close};
  }
  let lastTime=-Infinity;
  function setCandles(rows){
    if(disposed)throw new Error('Chart closed');
    const values=rows.map(normalize);
    if(values.some((v,i)=>i>0&&v.time<=values[i-1].time))throw new Error('Candles must be chronological');
    const first=lastTime===-Infinity;candleSeries.setData(values);lastTime=values.at(-1)?.time??-Infinity;if(first&&values.length){try{chart.timeScale().fitContent();chart.timeScale().setVisibleLogicalRange({from:Math.max(0,values.length-110),to:values.length+8});}catch(e){console.warn('Chart viewport:',e.message);}}
  }
  function updateCandle(row){
    if(disposed)throw new Error('Chart closed');
    const value=normalize(row);if(value.time<lastTime)throw new Error('Out-of-order tick');
    candleSeries.update(value);lastTime=value.time;
  }
  function add(id,plots){
    if(disposed)throw new Error('Chart closed');
    const series=[];
    try{
      for(const [i,plot] of plots.entries()){
        const line=chart.addSeries(LineSeries,{title:plot.title,color:palette[i%palette.length],lineWidth:2,priceLineVisible:false});
        series.push(line);line.setData(plot.points);
      }
      const layer={id,series};active.add(layer);return layer;
    }catch(e){for(const line of series)chart.removeSeries(line);throw e;}
  }
  function remove(layer){if(!active.delete(layer))return;for(const line of layer.series)chart.removeSeries(line);}
  function dispose(){if(disposed)return;disposed=true;active.clear();chart.remove();}
  function project(p){const x=chart.timeScale().timeToCoordinate(p.time),y=candleSeries.priceToCoordinate(p.price);return x===null||y===null?null:{x,y};}
  function onAnchor(fn){const cb=e=>{const rect=root.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;const bounds=paneBounds();if(x<0||y<0||x>=bounds.width||y>=bounds.height)return;const scale=chart.timeScale(),logical=scale.coordinateToLogical(x);if(!Number.isFinite(logical))return;const i=Math.round(logical),nearest=candleSeries.dataByIndex(i,-1)||candleSeries.dataByIndex(i,1);const time=nearest?.time,price=candleSeries.coordinateToPrice(y);if(Number.isSafeInteger(time)&&Number.isFinite(price)&&price>0)fn({time,price});};root.addEventListener('click',cb,true);return ()=>root.removeEventListener('click',cb,true);}
  function paneBounds(){return {width:chart.timeScale().width(),height:Math.max(0,root.clientHeight-chart.timeScale().height())};}
  function zoom(factor){
    if(disposed||lastTime===-Infinity||!Number.isFinite(factor)||factor<=0)return;
    const scale=chart.timeScale(),range=scale.getVisibleLogicalRange();
    if(!range||!Number.isFinite(range.from)||!Number.isFinite(range.to))return;
    const width=Math.max(8,Math.min(1000,(range.to-range.from)*factor));
    const center=(range.from+range.to)/2;
    scale.setVisibleLogicalRange({from:center-width/2,to:center+width/2});
  }
  function fit(){if(!disposed&&lastTime!==-Infinity)chart.timeScale().fitContent();}
  return {setCandles,updateCandle,add,remove,dispose,project,onAnchor,paneBounds,zoom,fit,layerCount:()=>active.size};
}

// Internal integration controller. Price display is indicative; history may use mixed provider sources.
// Live candles are locally estimated from midpoint ticks, reconciled with provider history on reconnect.
function createLiveChartController({feed,chart,onStatus=()=>{},onQuote=()=>{},onDiagnostic=()=>{},onHistory=()=>{},now=Date.now,staleMs=15000,retryBaseMs=2000,silentMs=20000}){
 let session=null,disposed=false;
 const current=s=>!disposed&&session===s&&!s.abort.signal.aborted;
 function status(s,state){if(current(s))onStatus({state,symbol:s.symbol,resolution:s.resolution});}
 function historyStatus(s,state){if(current(s))onHistory(state,{available:s.rows.length,limit:historyCaps[timeframe(s.resolution)],first:s.rows[0]?.openTime??null,last:s.rows.at(-1)?.closeTime??null});}
 function close(s){if(!s)return;s.abort.abort();clearInterval(s.watch);clearInterval(s.poll);clearTimeout(s.retry);if(s.stop)void s.stop();}
 function tick(s,q,source='stream'){
  if(!current(s)||q.symbol!==s.symbol||!Number.isFinite(q.time)||!Number.isFinite(q.mid))return;
  if(!isFreshQuote(q,now(),staleMs)){if(q.marketState==='closed'&&(!s.received||now()-s.received>staleMs))status(s,'market-closed');return;}
  if(q.time<s.lastTick)return;
  if(source==='stream'){s.streamReceived=now();s.failures=0;s.streamFault=false;s.marketClosed=false;s.pollFailures=0;s.nextPollAt=0;if(s.retry){clearTimeout(s.retry);s.retry=null;}}
  if(q.time===s.lastTick&&q.mid===s.lastMid)return;
  s.lastTick=q.time;s.lastMid=q.mid;s.received=now();
  if(!s.ready){s.pending.push({...q,transport:source});if(s.pending.length>5000)s.pending.shift();onQuote({symbol:s.symbol,mid:q.mid,providerTime:q.time,live:true,transport:source});status(s,'quote-only');return;}
  const prior=s.rows.at(-1),next=applyTick(prior,q,s.resolution);
  if(next!==prior){
   if(prior&&next.openTime===prior.openTime)s.rows[s.rows.length-1]=next;
   else{if(prior?.isOpen)s.rows[s.rows.length-1]={...prior,isOpen:false};s.rows.push(next);if(s.rows.length>historyCaps[timeframe(s.resolution)])s.rows.shift();}
   chart.updateCandle(next);
  }
  const gap=historyHasGap(s.rows,s.resolution,q.time);s.historyGap=gap;historyStatus(s,gap?'gap':'available');
  onQuote({symbol:s.symbol,mid:q.mid,providerTime:q.time,ageMs:now()-q.time,live:true,transport:source});
  status(s,source==='stream'?'live':'polling');
 }
 function closedCandle(s,row){
  if(!current(s)||!row.providerClosed||row.closeTime>now()+10000)return;
  if(!s.ready){s.pendingClosed.set(row.openTime,row);if(s.pendingClosed.size>historyCaps[timeframe(s.resolution)])s.pendingClosed.delete(s.pendingClosed.keys().next().value);return;}
  const merged=reconcileClosedCandle(s.rows,row,s.resolution);
  if(merged===s.rows)return;
  chart.setCandles(merged);s.rows=merged;
  s.historyGap=Number.isFinite(s.lastTick)&&historyHasGap(s.rows,s.resolution,s.lastTick);
  historyStatus(s,s.historyGap?'gap':'available');
 }
 async function refresh(s){
  if(!current(s)||s.refreshing||now()<Math.max(s.nextHistoryAt,feed.restBlockedUntil?.()||0))return;
  s.refreshing=true;s.lastHistoryAttempt=now();
  try{
   let rows;try{rows=await feed.candles(s.symbol,s.resolution,historyCaps[timeframe(s.resolution)],s.abort.signal);}catch(e){if(!current(s))return;onDiagnostic('History',e.message);if(e.status===429||e.status===503||e.status===400||e.status===404)throw e;rows=await feed.candles(s.symbol,s.resolution,50,s.abort.signal);}
   if(!current(s))return;
   if(!rows.length)throw new Error('No history');
   s.historyFailures=0;s.nextHistoryAt=0;
   const wasReady=s.ready;
   const merged=reconcileHistory(s.rows,rows,s.resolution);chart.setCandles(merged);s.rows=merged;s.ready=true;
   const last=s.rows.at(-1),fresh=s.received&&now()-s.received<=staleMs;
   s.historyGap=fresh&&historyHasGap(s.rows,s.resolution,s.lastTick);historyStatus(s,s.historyGap?'gap':'available');
   if(!fresh&&!s.marketClosed){onQuote({symbol:s.symbol,mid:last.close,providerTime:last.openTime,live:false});status(s,'snapshot');}
   if(!wasReady){const pending=s.pending.splice(0);s.lastTick=-Infinity;s.lastMid=null;for(const q of pending)tick(s,q,q.transport);for(const row of s.pendingClosed.values())closedCandle(s,row);s.pendingClosed.clear();}
  }catch(e){if(current(s)){s.nextHistoryAt=Math.max(e.retryAt||0,now()+Math.min(60000,5000*2**Math.min(s.historyFailures++,4)));onDiagnostic('History',e.message);if(!s.ready){historyStatus(s,'unavailable');if(!s.marketClosed)status(s,s.received&&now()-s.received<staleMs?'quote-only':'history-error');}}}
  finally{s.refreshing=false;}
 }
 async function poll(s){
  if(!current(s)||s.polling||document.hidden||now()<Math.max(s.nextPollAt,feed.restBlockedUntil?.()||0))return;
  if(s.streamReceived&&now()-s.streamReceived<3500)return;
  s.polling=true;
  try{
   const q=await feed.latest(s.symbol,s.abort.signal);
   if(!current(s)||(s.streamReceived&&now()-s.streamReceived<3500))return;
   s.pollFailures=0;s.marketClosed=q.marketState==='closed';
   s.nextPollAt=now()+(s.marketClosed?30000:isFreshQuote(q,now(),staleMs)?1000:5000);
   if(s.marketClosed){onQuote({symbol:s.symbol,mid:q.mid,providerTime:q.time,live:false,marketClosed:true});status(s,'market-closed');return;}
   tick(s,q,'rest');
  }catch(e){
   if(current(s)){s.nextPollAt=Math.max(e.retryAt||0,now()+Math.min(30000,1000*2**Math.min(++s.pollFailures,5)));onDiagnostic('Quote',e.message);}
  }finally{s.polling=false;}
 }
 function schedule(s){
  if(!current(s)||s.retry||s.connecting)return;
  const delay=Math.min(30000,retryBaseMs*2**Math.min(s.failures++,5));
  s.retry=setTimeout(()=>{s.retry=null;void connect(s);},delay);
 }
 async function connect(s){
  if(!current(s)||s.connecting)return;s.connecting=true;
  if(s.retry){clearTimeout(s.retry);s.retry=null;}
  const attempt=++s.attempt;s.streamFault=false;s.streamStarted=now();s.streamReceived=0;
  const valid=()=>current(s)&&s.attempt===attempt;
  try{
   if(s.stop){const stop=s.stop;s.stop=null;await stop();}
   if(!valid())return;
   const stop=await feed.subscribe(s.symbol,{signal:s.abort.signal,resolution:s.resolution,onTick:q=>{if(valid())tick(s,q);},onCandle:row=>{if(valid())closedCandle(s,row);},onStatus:v=>{
    if(!valid())return;
    if(v==='candle-unavailable'){onDiagnostic('Candle stream','Provider candle subscription unavailable; using tick aggregation and REST history');return;}
    if(v==='disconnected'||v==='error'){
     s.streamFault=true;
     if(!s.received||now()-s.received>staleMs)status(s,s.ready?'snapshot':'connection-error');
     schedule(s);
    }
   }});
   if(!valid()){await stop();return;}s.stop=stop;
   if(attempt>1)void refresh(s);
  }catch(e){if(valid()){s.streamFault=true;onDiagnostic('Stream',e.message);if(!s.received||now()-s.received>staleMs)status(s,s.ready?'snapshot':'connection-error');}}
  finally{if(valid()){s.connecting=false;if(s.streamFault)schedule(s);}}
 }
 async function open(symbol,resolution){
  if(disposed)throw new Error('Controller closed');
  close(session);
  const s={symbol,resolution,abort:new AbortController(),rows:[],pending:[],pendingClosed:new Map(),ready:false,refreshing:false,connecting:false,lastTick:-Infinity,received:0,historyGap:false,lastHistoryAttempt:0,streamReceived:0,streamStarted:0,streamFault:false,failures:0,attempt:0,lastMid:null,marketClosed:false,pollFailures:0,nextPollAt:0,historyFailures:0,nextHistoryAt:0,polling:false,poll:null,stop:null,retry:null,watch:null};
  session=s;chart.setCandles([]);historyStatus(s,'loading');status(s,'loading');
  // REST history and streaming are independent. A blocked WebSocket must never block candle display.
  const history=refresh(s);void connect(s);void poll(s);s.poll=setInterval(()=>void poll(s),1000);
  s.watch=setInterval(()=>{
   if(!current(s))return;
   if(!s.connecting&&!s.retry&&(s.streamFault||now()-(s.streamReceived||s.streamStarted)>silentMs))schedule(s);
   if(!s.ready||!s.received||now()-s.received>staleMs){if(s.ready&&!s.marketClosed)status(s,'snapshot');if(!s.marketClosed||!s.ready)void refresh(s);}
   else if(s.historyGap&&now()-s.lastHistoryAttempt>=30000){void refresh(s);}
  },5000);
  await history;
 }
 function candles(){return session?.rows.map(c=>({...c}))||[];}
 async function dispose(){if(disposed)return;disposed=true;close(session);session=null;}
 return {open,candles,dispose};
}

// Session-only drawings: deliberately no persistence or user data inside the sandbox.
function createDrawingSession(){
 const books=new Map();let key=null,kind=null,points=[],cloud=null,ready=true,awaitingCloud=false,sequence=0,id=0,editId=null,revision=0;
 function open(symbol,resolution){
  const request=++sequence;key=JSON.stringify([symbol,resolution]);kind=null;points=[];editId=null;revision++;
  if(!cloud){ready=!awaitingCloud;return;}
  ready=false;books.set(key,[]);
  void cloud.open(symbol,resolution).then(rows=>{if(request!==sequence)return;books.set(key,rows);ready=true;revision++;}).catch(()=>{});
 }
 function setCloud(value){cloud=value;awaitingCloud=false;if(key){const [s,r]=JSON.parse(key);open(s,r);}}
 function suspend(){awaitingCloud=true;ready=false;cancel();}
 function select(next){if(!ready||!['trendline','rectangle','fibonacci','horizontal'].includes(next))return;kind=next;points=[];editId=null;}
 function cancel(){kind=null;points=[];editId=null;}
 function rows(){return (books.get(key)||[]).map(r=>({...r,points:r.points.map(p=>({...p}))}));}
 function save(){if(cloud)void cloud.replace(rows()).catch(()=>{});}
 function add(point){
  if(!ready||!kind||key===null||!Number.isSafeInteger(point.time)||point.time<=0||!Number.isFinite(point.price)||point.price<=0)return false;
  points.push({time:point.time,price:point.price});
  if(points.length<(kind==='horizontal'?1:2))return false;
  const list=rows();
  if(editId){const index=list.findIndex(r=>r.id===editId);if(index<0){cancel();return false;}list[index]={...list[index],points};}
  else{if(list.length>=200){cancel();return false;}list.push({id:globalThis.crypto?.randomUUID?.()||('draw-'+Date.now()+'-'+(++id)),kind,points,color:'#2962ff'});}
  books.set(key,list);revision++;cancel();save();return true;
 }
 function undo(){if(ready&&key!==null){books.set(key,rows().slice(0,-1));revision++;save();}cancel();}
 function edit(id){if(!ready)return false;const row=rows().find(r=>r.id===id);if(!row)return false;kind=row.kind;points=[];editId=id;return true;}
 function erase(id){if(!ready||!rows().some(r=>r.id===id))return false;cancel();books.set(key,rows().filter(r=>r.id!==id));revision++;save();return true;}
 function recolor(id,color){if(!ready||!/^#[0-9a-fA-F]{6}$/.test(color)||!rows().some(r=>r.id===id))return false;books.set(key,rows().map(r=>r.id===id?{...r,color}:r));revision++;save();return true;}
 function retry(){return cloud?.retry();}
 function close(){cloud?.close();}
 return {open,select,cancel,rows,add,undo,edit,erase,recolor,setCloud,suspend,retry,close,selected:()=>kind,revision:()=>revision,ready:()=>ready};
}
function mountSessionDrawings(root,chart,session){
 const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');
 Object.assign(canvas.style,{position:'absolute',left:'0',top:'0',pointerEvents:'none',zIndex:'2'});
 root.style.position='relative';root.append(canvas);
 const buttons=[...document.querySelectorAll('[data-drawing]')],ctx=canvas.getContext('2d');
 const picker=document.getElementById('draw-select'),edit=document.getElementById('draw-edit'),remove=document.getElementById('draw-delete'),color=document.getElementById('draw-color');let shownRevision=-1;
 function manager(){
  if(shownRevision!==session.revision()){shownRevision=session.revision();const id=picker.value,rows=session.rows();picker.replaceChildren(new Option('Drawings',''));rows.forEach((r,i)=>picker.add(new Option(r.kind+' '+(i+1),r.id)));if(rows.some(r=>r.id===id))picker.value=id;}
  const selected=session.rows().find(r=>r.id===picker.value);const disabled=!selected||!session.ready();edit.disabled=remove.disabled=color.disabled=disabled;if(selected)color.value=selected.color;
 }
 picker.onchange=()=>{session.cancel();sync();};
 edit.onclick=()=>{if(session.edit(picker.value))sync();};
 remove.onclick=()=>{session.erase(picker.value);sync();};
 color.onchange=()=>{session.recolor(picker.value,color.value);sync();};
 function sync(){for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.drawing===session.selected()));manager();}
 for(const b of buttons)b.addEventListener('click',()=>{session.selected()===b.dataset.drawing?session.cancel():session.select(b.dataset.drawing);sync();});
 document.getElementById('draw-undo').addEventListener('click',()=>{session.undo();sync();});
 document.getElementById('draw-cancel').addEventListener('click',()=>{session.cancel();sync();});
 const off=chart.onAnchor(p=>{session.add(p);sync();});
 let frame=0,closed=false;
 function render(){
  if(closed)return;
  if(shownRevision!==session.revision())sync();
  const {width,height}=chart.paneBounds(),ratio=window.devicePixelRatio||1;
  if(width>0&&height>0&&ctx){
   const w=Math.round(width*ratio),h=Math.round(height*ratio);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;canvas.style.width=width+'px';canvas.style.height=height+'px';}
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);ctx.lineWidth=1.5;ctx.strokeStyle='#2962ff';ctx.fillStyle='#2962ff';
   function line(x1,y1,x2,y2){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
   for(const row of session.rows()){
    ctx.strokeStyle=row.color;ctx.fillStyle=row.color;
    const [a,b]=row.points.map(p=>chart.project(p));if(!a||(!b&&row.kind!=='horizontal'))continue;
    if(row.kind==='horizontal')line(0,a.y,width,a.y);
    else if(row.kind==='trendline')line(a.x,a.y,b.x,b.y);
    else if(row.kind==='rectangle'){ctx.globalAlpha=.12;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.globalAlpha=1;ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);}
    else if(row.kind==='fibonacci'){for(const n of [0,.236,.382,.5,.618,.786,1]){const p=row.points[0],q=chart.project({time:p.time,price:p.price+(row.points[1].price-p.price)*n});if(q){line(Math.min(a.x,b.x),q.y,Math.max(a.x,b.x),q.y);ctx.font='11px sans-serif';ctx.fillText(n.toFixed(3),Math.min(a.x,b.x)+4,q.y-3);}}}
   }
  }
  frame=requestAnimationFrame(render);
 }
 frame=requestAnimationFrame(render);
 return {sync,dispose(){closed=true;cancelAnimationFrame(frame);off();canvas.remove();}};
}
const chart=createPineChart(document.getElementById('chart'));
const drawingSession=createDrawingSession();
const drawingUI=mountSessionDrawings(document.getElementById('chart'),chart,drawingSession);
// Cloud mode is only requested by an explicitly enabled authenticated dashboard.
let cloudRequested=new URLSearchParams(location.hash.slice(1)).has('drawing');
const drawingNote=document.querySelector('.drawing-note');
if(cloudRequested){
 const connect=async()=>{
  drawingSession.suspend();drawingNote.textContent='Connecting drawings';
  try{
   const {connectDrawingFrame,createCloudDrawingSession}=window.PSPCloudDrawings||{};
   if(typeof connectDrawingFrame!=='function')throw Error('Drawing client unavailable');
   const client=await connectDrawingFrame();
   drawingSession.setCloud(createCloudDrawingSession({client,onStatus:value=>{drawingNote.textContent=value;document.getElementById('draw-retry').hidden=value!=='Unsaved drawings';}}));
  }catch(e){drawingNote.textContent='Drawing connection failed';console.warn('Drawing connection:',String(e?.message||e));}
 };
 void connect();
}
document.getElementById('draw-retry')?.addEventListener('click',()=>{void drawingSession.retry()?.catch(()=>{});});
const feed=createBiquoteFeed({signalR:window.signalR});
const states={loading:'Loading…',connecting:'Connecting…',live:'Live',polling:'Live · 1s',snapshot:'Snapshot','market-closed':'Market closed','quote-only':'Live quote · loading chart','connection-error':'Offline','history-error':'Data unavailable'};
let generation=0;
const controller=createLiveChartController({feed,chart,onStatus:s=>{status.textContent=states[s.state]||s.state;if(['snapshot','connection-error','history-error'].includes(s.state)&&/^(Live indicative quote|Latest indicative quote)/.test(price.title))price.title='Last received quote (not live)';},onHistory:(state,coverage)=>{const el=document.getElementById('history-status');el.dataset.state=state;el.dataset.available=String(coverage.available);el.dataset.limit=String(coverage.limit);const count=coverage.available+' bars';el.textContent=state==='loading'?'Loading history…':state==='unavailable'?'History unavailable':state==='gap'?count+' · delayed':count;el.title='Available chart candles: '+coverage.available+'; rolling provider window: '+coverage.limit+'. Count includes the current candle if present; continuity is not guaranteed.';},onDiagnostic:(kind,message)=>{status.title=kind+': '+String(message).slice(0,180);console.warn('PSP chart '+kind,message);},onQuote:q=>{price.textContent=q.mid.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6});price.title=q.live?(q.transport==='rest'?'Latest indicative quote (1s polling)':'Live indicative quote'):(q.marketClosed?'Last market quote (market closed)':'Latest candle close (not live)');}});
const timeframeButtons=[...document.querySelectorAll('[data-resolution]')];
function syncTimeframeButtons(){for(const b of timeframeButtons)b.setAttribute('aria-pressed',String(b.dataset.resolution===resolution.value));}
for(const b of timeframeButtons)b.addEventListener('click',()=>{if(resolution.value===b.dataset.resolution)return;resolution.value=b.dataset.resolution;void open();});
document.getElementById('zoom-in').addEventListener('click',()=>chart.zoom(0.8));
document.getElementById('zoom-out').addEventListener('click',()=>chart.zoom(1.25));
document.getElementById('fit-chart').addEventListener('click',()=>chart.fit());
async function open(){const n=++generation;syncTimeframeButtons();drawingSession.open(symbol.value,resolution.value);drawingUI.sync();price.textContent='—';error.textContent='';try{await controller.open(symbol.value,resolution.value);}catch(e){if(n===generation)error.textContent='Feed unavailable. Use Reconnect to retry.';}}
symbol.onchange=resolution.onchange=document.getElementById('retry').onclick=open;
feed.active(AbortSignal.timeout(10000)).then(rows=>{const names=new Set([...symbol.options].map(x=>x.value));for(const item of rows.sort((a,b)=>a.symbol.localeCompare(b.symbol))){if(!names.has(item.symbol)){symbol.add(new Option(item.symbol,item.symbol));names.add(item.symbol);}}}).catch(()=>{});
window.addEventListener('pagehide',()=>{drawingSession.close();drawingUI.dispose();controller.dispose();chart.dispose();},{once:true});
open();
}catch(e){status.textContent='Chart unavailable';error.textContent='Chart dependencies could not load. Reopen this tab to retry.';}
})();