(()=>{'use strict';
const status=document.getElementById('status'),error=document.getElementById('error'),price=document.getElementById('price'),symbol=document.getElementById('symbol'),resolution=document.getElementById('resolution');
try{
// Biquote public read-only feed. Never send user identity or indicator code to this service.
const {intervals,durations,historyCaps,symbolName,timeframe,bar,normalizeTick,isFreshQuote,normalizeHistory,applyTick,createIncrementalEngine,reconcileHistory,reconcileClosedCandle,retryDelayMs,createBiquoteRest,createBiquoteStream}=globalThis.PSPBiquoteCore;
function createBiquoteFeed(options={}){return globalThis.PSPProviderSelection.createExistingBiquoteRouter(options);}
// Merge rather than resetting the locally observed chart when REST history lags.
// Controllable chart adapter. No market-data provider or script execution is embedded here.
const {normalizeChartCandle,normalizeChartCandles,createFrameScheduler,projectChartPoint,chartPaneBounds,drawChartGeometry}=globalThis.PSPChartCore;
const {createChart,CandlestickSeries,LineSeries}=window.LightweightCharts;
const palette=['#f59e0b','#38bdf8','#a78bfa','#22c55e','#f472b6'];
function createPineChart(root){
  const chart=createChart(root,{autoSize:true,localization:{locale:'en-US'},layout:{background:{color:'#ffffff'},textColor:'#131722',attributionLogo:false},grid:{vertLines:{color:'#f0f3fa'},horzLines:{color:'#f0f3fa'}},rightPriceScale:{borderColor:'#e0e3eb'},timeScale:{timeVisible:true,secondsVisible:false,borderColor:'#e0e3eb',rightOffset:8,barSpacing:8}});
  const candleSeries=chart.addSeries(CandlestickSeries,{upColor:'#089981',downColor:'#f23645',borderVisible:false,wickUpColor:'#089981',wickDownColor:'#f23645'});
  const active=new Set();
  let disposed=false;
  let lastTime=-Infinity,displayPrecision=2,formatter=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  // The chart library requires a display step. This is not a verified provider minimum increment.
  function setDisplayPrecision(digits){
   if(digits===displayPrecision)return;
   displayPrecision=digits;formatter=new Intl.NumberFormat('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
   candleSeries.applyOptions({priceFormat:{type:'price',precision:digits,minMove:10**(-digits)}});
  }
  function observePrices(values){setDisplayPrecision(globalThis.PSPBiquoteCore.observedDisplayPrecision(values,displayPrecision));}
  function resetPricePrecision(){setDisplayPrecision(2);}
  function setMetadataPrecision(digits){if(Number.isInteger(digits)&&digits>=0&&digits<=12)setDisplayPrecision(Math.max(displayPrecision,digits));}
  function formatPrice(value){observePrices([value]);return formatter.format(value);}
  const frames=createFrameScheduler({set:values=>candleSeries.setData(values),update:value=>candleSeries.update(value),onError:e=>console.warn('Chart render:',e.message)});
  function setCandles(rows){
    if(disposed)throw new Error('Chart closed');
    const values=normalizeChartCandles(rows);
    if(values.length)observePrices(values.flatMap(v=>[v.open,v.high,v.low,v.close]));
    const first=lastTime===-Infinity;frames.reset(values);lastTime=values.at(-1)?.time??-Infinity;if(first&&values.length){try{chart.timeScale().fitContent();chart.timeScale().setVisibleLogicalRange({from:Math.max(0,values.length-110),to:values.length+8});}catch(e){console.warn('Chart viewport:',e.message);}}
  }
  function updateCandle(row){
    if(disposed)throw new Error('Chart closed');
    const value=normalizeChartCandle(row);observePrices([value.open,value.high,value.low,value.close]);if(value.time<lastTime)throw new Error('Out-of-order tick');
    frames.push(value);lastTime=value.time;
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
  function dispose(){if(disposed)return;disposed=true;frames.dispose();active.clear();chart.remove();}
  function project(p){const direct=projectChartPoint(chart,candleSeries,p);if(direct)return direct;const values=frames.snapshot(),y=candleSeries.priceToCoordinate(p.price);if(values.length<2||y===null)return null;let lo=0,hi=values.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(values[m].time<=p.time)lo=m;else hi=m;}const a=values[lo].time,b=values[hi].time;const x=chart.timeScale().logicalToCoordinate(lo+(p.time-a)/(b-a));return x===null?null:{x,y};}
  function pointAt(x,y){const bounds=paneBounds();if(x<0||y<0||x>=bounds.width||y>=bounds.height)return null;const logical=chart.timeScale().coordinateToLogical(x),value=candleSeries.coordinateToPrice(y),rows=frames.snapshot();if(!Number.isFinite(logical)||!Number.isFinite(value)||value<=0||rows.length<2)return null;const i=Math.max(0,Math.min(rows.length-2,Math.floor(logical)));const time=Math.round(rows[i].time+(logical-i)*(rows[i+1].time-rows[i].time));return Number.isSafeInteger(time)&&time>0?{time,price:value}:null;}
  function theme(dark){const bg=dark?'#131722':'#ffffff',fg=dark?'#d1d4dc':'#131722',grid=dark?'#242936':'#f0f3fa',border=dark?'#353a47':'#e0e3eb';chart.applyOptions({layout:{background:{color:bg},textColor:fg},grid:{vertLines:{color:grid},horzLines:{color:grid}},rightPriceScale:{borderColor:border},timeScale:{borderColor:border}});}
  let navigationEnabled=true;
  function drawingNavigation(enabled){if(navigationEnabled===enabled)return;navigationEnabled=enabled;chart.applyOptions({handleScroll:enabled,handleScale:enabled});root.style.touchAction=enabled?'':'none';}
  function latest(){chart.timeScale().scrollToRealTime();}
  function onAnchor(fn){const cb=e=>{const rect=root.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;const bounds=paneBounds();if(x<0||y<0||x>=bounds.width||y>=bounds.height)return;const scale=chart.timeScale(),logical=scale.coordinateToLogical(x);if(!Number.isFinite(logical))return;const i=Math.round(logical),nearest=candleSeries.dataByIndex(i,-1)||candleSeries.dataByIndex(i,1);const time=nearest?.time,price=candleSeries.coordinateToPrice(y);if(Number.isSafeInteger(time)&&Number.isFinite(price)&&price>0)fn({time,price});};root.addEventListener('click',cb,true);return ()=>root.removeEventListener('click',cb,true);}
  function paneBounds(){return chartPaneBounds(root,chart);}
  function zoom(factor){
    if(disposed||lastTime===-Infinity||!Number.isFinite(factor)||factor<=0)return;
    const scale=chart.timeScale(),range=scale.getVisibleLogicalRange();
    if(!range||!Number.isFinite(range.from)||!Number.isFinite(range.to))return;
    const width=Math.max(8,Math.min(1000,(range.to-range.from)*factor));
    const center=(range.from+range.to)/2;
    scale.setVisibleLogicalRange({from:center-width/2,to:center+width/2});
  }
  function fit(){if(!disposed&&lastTime!==-Infinity)chart.timeScale().fitContent();}
  return {setCandles,updateCandle,add,remove,dispose,project,pointAt,onAnchor,paneBounds,theme,drawingNavigation,latest,zoom,fit,resetPricePrecision,setMetadataPrecision,formatPrice,renderMetrics:frames.metrics,layerCount:()=>active.size};
}

// Internal integration controller. Price display is indicative; history may use mixed provider sources.
// Live candles are locally estimated from midpoint ticks, reconciled with provider history on reconnect.
function createLiveChartController({feed,chart,onStatus=()=>{},onQuote=()=>{},onDiagnostic=()=>{},onHistory=()=>{},onDisplay=()=>{},now=Date.now,staleMs=15000,retryBaseMs=2000,silentMs=20000,random=Math.random}){
 let session=null,disposed=false,displayed=null;
 const snapshots=new Map();
 const key=(symbol,resolution)=>JSON.stringify([symbol,resolution]);
 function remember(s){if(!s?.ready||s.source!=='biquote'||!s.rows.length)return;const k=key(s.symbol,s.resolution);snapshots.delete(k);snapshots.set(k,{at:now(),rows:s.rows.map(r=>({...r})),source:s.source});while(snapshots.size>7)snapshots.delete(snapshots.keys().next().value);}
 function show(s,mode){if(!current(s))return;const first=!displayed||displayed.symbol!==s.symbol||displayed.resolution!==s.resolution;chart.setCandles(s.rows);displayed={symbol:s.symbol,resolution:s.resolution};if(first)onDisplay({...displayed,mode});else onDisplay({...displayed,mode:'refresh'});}
 const current=s=>!disposed&&session===s&&!s.abort.signal.aborted;
 function status(s,state){if(current(s)&&s.displayState!==state){s.displayState=state;onStatus({state,symbol:s.symbol,resolution:s.resolution});}}
 function historyStatus(s,state){if(current(s))onHistory(state,{available:s.rows.length,limit:historyCaps[timeframe(s.resolution)],first:s.rows[0]?.openTime??null,last:s.rows.at(-1)?.closeTime??null});}
 function close(s){if(!s)return;s.abort.abort();s.engine.dispose();clearInterval(s.watch);clearInterval(s.poll);clearTimeout(s.retry);if(s.stop)void s.stop();s.releaseHandoff?.();}
 function tick(s,q,source='stream'){
  if(!current(s)||q.symbol!==s.symbol||s.source&&q.provider&&q.provider!==s.source||!Number.isFinite(q.time)||!Number.isFinite(q.mid))return;
  if(!isFreshQuote(q,now(),staleMs)){if(q.marketState==='closed'&&(!s.received||now()-s.received>staleMs))status(s,'market-closed');return;}
  if(q.time<s.lastTick)return;
  if(source==='stream'){s.streamReceived=now();s.failures=0;s.streamFault=false;s.marketClosed=false;s.pollFailures=0;s.nextPollAt=0;if(s.retry){clearTimeout(s.retry);s.retry=null;}}
  if(source==='rest'&&q.time===s.lastTick&&q.mid===s.lastMid&&q.bid===s.lastBid&&q.ask===s.lastAsk)return;
  s.lastTick=q.time;s.lastMid=q.mid;s.lastBid=q.bid;s.lastAsk=q.ask;s.received=now();
  if(!s.ready){s.pending.push({...q,transport:source});if(s.pending.length>5000){s.pending=[];s.pendingOverflow=true;historyStatus(s,'gap');status(s,'history-error');return;}onQuote({symbol:s.symbol,mid:q.mid,providerTime:q.time,live:true,transport:source});status(s,'quote-only');return;}
  const next=s.engine.ingest(q,{transport:source});s.rows=s.engine.rows();if(next)chart.updateCandle(next);
  const bucket=Math.floor(q.time/durations[timeframe(s.resolution)]);if(s.gapBucket!==bucket){s.gapBucket=bucket;s.historyGap=s.engine.gap(q.time);historyStatus(s,s.historyGap?'gap':'available');}
  onQuote({symbol:s.symbol,mid:q.mid,providerTime:q.time,ageMs:now()-q.time,live:true,transport:source});
  status(s,source==='stream'?'live':'polling');
 }
 function closedCandle(s,row){
  if(!current(s)||s.source&&row.provider&&row.provider!==s.source||!row.providerClosed||row.closeTime>now()+10000)return;
  if(!s.ready){s.pendingClosed.set(row.openTime,row);if(s.pendingClosed.size>historyCaps[timeframe(s.resolution)])s.pendingClosed.delete(s.pendingClosed.keys().next().value);return;}
  const merged=reconcileClosedCandle(s.rows,row,s.resolution);
  if(merged===s.rows)return;
  s.rows=s.engine.replace(merged,{preserveOrder:true});chart.setCandles(s.rows);s.gapBucket=null;
  s.historyGap=Number.isFinite(s.lastTick)&&s.engine.gap(s.lastTick);
  historyStatus(s,s.historyGap?'gap':'available');
 }
 async function refresh(s){
  if(!current(s)||s.refreshing||now()<Math.max(s.nextHistoryAt,feed.restBlockedUntil?.()||0))return;
  s.refreshing=true;s.lastHistoryAttempt=now();const epoch=s.sourceEpoch;
  try{
   let rows;try{rows=await feed.candles(s.symbol,s.resolution,historyCaps[timeframe(s.resolution)],s.abort.signal);}catch(e){if(!current(s)||epoch!==s.sourceEpoch)return;onDiagnostic('History',e.message);if([400,401,403,404,429,503].includes(e.status))throw e;rows=await feed.candles(s.symbol,s.resolution,50,s.abort.signal);}
   if(!current(s)||epoch!==s.sourceEpoch)return;
   if(!rows.length||s.source&&rows.some(r=>r.provider&&r.provider!==s.source))throw new Error('No compatible history');
   s.source=rows[0].provider??s.source;
   if(s.pendingOverflow){s.pending=[];s.pendingOverflow=false;throw new Error('History reconciliation required after event overflow');}
   s.historyFailures=0;s.nextHistoryAt=0;
   const wasReady=s.ready;
   const merged=reconcileHistory(s.rows,rows,s.resolution);s.rows=s.engine.replace(merged,{preserveOrder:wasReady});s.ready=true;show(s,'provider');s.gapBucket=null;
   const last=s.rows.at(-1),fresh=s.received&&now()-s.received<=staleMs;
   s.historyGap=fresh&&s.engine.gap(s.lastTick);historyStatus(s,s.historyGap?'gap':'available');
   if(!fresh&&!s.marketClosed){onQuote({symbol:s.symbol,mid:last.close,providerTime:last.openTime,live:false});status(s,'snapshot');}
   if(!wasReady){const pending=s.pending.splice(0);s.lastTick=-Infinity;s.lastMid=null;for(const q of pending)tick(s,q,q.transport);for(const row of s.pendingClosed.values())closedCandle(s,row);s.pendingClosed.clear();}
  }catch(e){if(current(s)&&epoch===s.sourceEpoch){s.nextHistoryAt=Math.max(e.retryAt||0,now()+Math.min(60000,5000*2**Math.min(s.historyFailures++,4)));onDiagnostic('History',e.message);if(!s.ready){historyStatus(s,'unavailable');if(!s.marketClosed)status(s,s.received&&now()-s.received<staleMs?'quote-only':'history-error');}}}
  finally{s.refreshing=false;}
 }
 async function poll(s){
  if(!current(s)||s.polling||document.hidden||now()<Math.max(s.nextPollAt,feed.restBlockedUntil?.()||0))return;
  if(s.streamReceived&&now()-s.streamReceived<3500)return;
  s.polling=true;const epoch=s.sourceEpoch;
  try{
   const q=await feed.latest(s.symbol,s.abort.signal);
   if(!current(s)||epoch!==s.sourceEpoch||s.source&&q.provider&&q.provider!==s.source||(s.streamReceived&&now()-s.streamReceived<3500))return;
   s.pollFailures=0;s.marketClosed=q.marketState==='closed';
   s.nextPollAt=now()+(s.marketClosed?30000:isFreshQuote(q,now(),staleMs)?1000:5000);
   if(s.marketClosed){onQuote({symbol:s.symbol,mid:q.mid,providerTime:q.time,live:false,marketClosed:true});status(s,'market-closed');return;}
   tick(s,q,'rest');
  }catch(e){
   if(current(s)&&epoch===s.sourceEpoch){s.nextPollAt=Math.max(e.retryAt||0,now()+Math.min(30000,1000*2**Math.min(++s.pollFailures,5)));onDiagnostic('Quote',e.message);}
  }finally{s.polling=false;}
 }
 // Future authorized transition: replace the source-specific series atomically, never merge it.
 function transition(s,t){
  if(!current(s)||t.instrument!==s.symbol||t.resolution!==s.resolution||!t.rows?.length||t.rows.some(r=>r.provider!==t.provider||r.instrument!==t.providerInstrument)||s.source&&s.source!==t.previous)return false;
  const rows=t.rows.slice(-historyCaps[timeframe(s.resolution)]);
  try{chart.setCandles(rows);}catch{return false;}
  s.sourceEpoch++;s.source=t.provider;s.rows=s.engine.replace(rows);s.pending=[];s.pendingClosed.clear();s.pendingOverflow=false;s.ready=true;s.lastTick=-Infinity;s.lastMid=null;s.lastBid=null;s.lastAsk=null;s.received=0;s.streamReceived=0;s.marketClosed=false;s.gapBucket=null;s.historyGap=false;
  try{historyStatus(s,'available');onQuote({symbol:s.symbol,mid:rows.at(-1).close,providerTime:rows.at(-1).openTime,provider:t.provider,live:false});status(s,'snapshot');}catch{}
  return true;
 }
 function schedule(s){
  if(!current(s)||s.retry||s.connecting||s.failures>=4)return;
  const delay=Math.min(30000,Math.round(retryBaseMs*2**s.failures++*(0.9+random()*0.2)));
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
   const stop=await feed.subscribe(s.symbol,{signal:s.abort.signal,resolution:s.resolution,historyCount:historyCaps[timeframe(s.resolution)],onTransition:t=>valid()&&transition(s,t),onTick:q=>{if(valid())tick(s,q);},onCandle:row=>{if(valid())closedCandle(s,row);},onOverflow:()=>{if(!valid())return;s.streamFault=true;s.ready=false;s.pending=[];s.pendingOverflow=true;historyStatus(s,'gap');status(s,'history-error');schedule(s);},onStatus:v=>{
    if(!valid())return;
    if(v==='candle-unavailable'){onDiagnostic('Candle stream','Provider candle subscription unavailable; using tick aggregation and REST history');return;}
    if(v==='unavailable'){s.streamFault=true;status(s,s.ready?'snapshot':'connection-error');return;}
    if(v==='disconnected'||v==='error'||v==='degraded'){
     s.streamFault=true;
     if(!s.received||now()-s.received>staleMs)status(s,s.ready?'snapshot':'connection-error');
     schedule(s);
    }
   }});
   if(!valid()){await stop();return;}s.stop=stop;
   if(attempt>1)void refresh(s);
  }catch(e){if(valid()){s.streamFault=true;onDiagnostic('Stream',e.message);if(!s.received||now()-s.received>staleMs)status(s,s.ready?'snapshot':'connection-error');}}
  finally{s.releaseHandoff?.();s.releaseHandoff=null;if(valid()){s.connecting=false;if(s.streamFault)schedule(s);}}
 }
 async function open(symbol,resolution){
  if(disposed)throw new Error('Controller closed');
  const releaseHandoff=session?.symbol===symbol&&feed.retain?feed.retain(symbol):()=>{};
  remember(session);close(session);
  const s={symbol,resolution,engine:createIncrementalEngine({symbol,resolution}),source:null,sourceEpoch:0,abort:new AbortController(),rows:[],pending:[],pendingClosed:new Map(),ready:false,refreshing:false,connecting:false,lastTick:-Infinity,received:0,historyGap:false,lastHistoryAttempt:0,streamReceived:0,streamStarted:0,streamFault:false,failures:0,attempt:0,lastMid:null,marketClosed:false,pollFailures:0,nextPollAt:0,historyFailures:0,nextHistoryAt:0,polling:false,poll:null,stop:null,retry:null,watch:null};
  s.releaseHandoff=releaseHandoff;session=s;
  const sameSymbol=displayed?.symbol===symbol;
  if(!sameSymbol){chart.resetPricePrecision?.();chart.setCandles([]);displayed=null;}
  const cached=snapshots.get(key(symbol,resolution));
  if(cached&&now()-cached.at<=30000&&cached.source==='biquote'){
   s.source=cached.source;s.rows=s.engine.replace(cached.rows);s.ready=true;show(s,'memory');historyStatus(s,'available');status(s,'snapshot');
  }else{historyStatus(s,'loading');status(s,'loading');}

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
 async function dispose(){if(disposed)return;disposed=true;close(session);session=null;displayed=null;snapshots.clear();}
 function resume(){const s=session;if(!s||!current(s))return;s.failures=0;if(s.streamFault)void connect(s);void refresh(s);void poll(s);}
 function suspend(){close(session);session=null;displayed=null;snapshots.clear();chart.setCandles([]);}
 return {open,candles,dispose,resume,suspend,displayed:()=>displayed?{...displayed}:null};
}

// Session-only drawings: deliberately no persistence or user data inside the sandbox.
function createDrawingSession(){
 const books=new Map(),histories=new Map();let key=null,kind=null,points=[],cloud=null,ready=true,awaitingCloud=false,sequence=0,id=0,editId=null,revision=0,pending=false;
 function open(symbol,resolution){
  const request=++sequence;key=JSON.stringify([symbol,resolution]);kind=null;points=[];editId=null;revision++;
  if(!cloud){ready=!awaitingCloud;return;}
  ready=false;books.set(key,[]);
  void cloud.open(symbol,resolution).then(rows=>{if(request!==sequence)return;books.set(key,rows);ready=true;revision++;}).catch(()=>{});
 }
 function setCloud(value){cloud=value;awaitingCloud=false;if(key){const [s,r]=JSON.parse(key);open(s,r);}}
 function suspend(){awaitingCloud=true;ready=false;cancel();}
 function select(next){if(!ready||pending||!['trendline','rectangle','fibonacci','horizontal'].includes(next))return;kind=next;points=[];editId=null;}
 function cancel(){kind=null;points=[];editId=null;}
 function rows(){return (books.get(key)||[]).map(r=>({...r,points:r.points.map(p=>({...p})),...(r.style?{style:{...r.style}}:{})}));}
 function history(){if(!histories.has(key))histories.set(key,{undo:[],redo:[]});return histories.get(key);}
 function commit(next){const h=history();h.undo.push(rows());if(h.undo.length>50)h.undo.shift();h.redo=[];books.set(key,next);revision++;save();}
 function redo(){if(ready&&!pending&&key!==null){const h=history();if(h.redo.length){h.undo.push(rows());books.set(key,h.redo.pop());revision++;save();}}cancel();}
 function patch(id,changes){const list=rows(),i=list.findIndex(r=>r.id===id);if(!ready||pending||i<0)return false;const row=list[i];if(row.style?.locked&&changes.points)return false;if(changes.points&&(!Array.isArray(changes.points)||changes.points.length!==row.points.length||changes.points.some(p=>!Number.isSafeInteger(p.time)||p.time<=0||!Number.isFinite(p.price)||p.price<=0)))return false;list[i]={...row,...changes,...(changes.style?{style:{...row.style,...changes.style}}:{})};commit(list);return true;}
 function duplicate(id){const list=rows(),row=list.find(r=>r.id===id);if(!ready||pending||!row||list.length>=200)return null;const copy={...row,id:globalThis.crypto?.randomUUID?.()||('draw-'+Date.now()+'-'+(++id))};commit([...list,copy]);return copy.id;}
 function save(){if(cloud)void cloud.replace(rows()).catch(()=>{});}
 function add(point){
  if(!ready||pending||!kind||key===null||!Number.isSafeInteger(point.time)||point.time<=0||!Number.isFinite(point.price)||point.price<=0)return false;
  points.push({time:point.time,price:point.price});
  if(points.length<(kind==='horizontal'?1:2))return false;
  const list=rows();
  if(editId){const index=list.findIndex(r=>r.id===editId);if(index<0){cancel();return false;}list[index]={...list[index],points};}
  else{if(list.length>=200){cancel();return false;}list.push({id:globalThis.crypto?.randomUUID?.()||('draw-'+Date.now()+'-'+(++id)),kind,points,color:'#2962ff'});}
  commit(list);cancel();return true;
 }
 function undo(){if(ready&&!pending&&key!==null){const h=history(),current=rows();if(h.undo.length){h.redo.push(current);books.set(key,h.undo.pop());revision++;save();}else if(current.length){h.redo.push(current);books.set(key,current.slice(0,-1));revision++;save();}}cancel();}
 function edit(id){if(!ready||pending)return false;const row=rows().find(r=>r.id===id);if(!row)return false;kind=row.kind;points=[];editId=id;return true;}
 function erase(id){if(!ready||pending||!rows().some(r=>r.id===id))return false;cancel();commit(rows().filter(r=>r.id!==id));return true;}
 function recolor(id,color){if(!ready||!/^#[0-9a-fA-F]{6}$/.test(color)||!rows().some(r=>r.id===id))return false;return patch(id,{color});}
 function retry(){return cloud?.retry();}
 function close(){cloud?.close();}
 return {open,select,cancel,rows,add,undo,redo,patch,duplicate,edit,erase,recolor,setCloud,suspend,retry,close,anchors:()=>points.map(p=>({...p})),setPending:v=>{pending=v;if(v)cancel();},selected:()=>kind,revision:()=>revision,ready:()=>ready&&!pending};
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
 const controls={opacity:document.getElementById('draw-opacity'),extension:document.getElementById('draw-extend'),text:document.getElementById('draw-text'),locked:document.getElementById('draw-lock'),hidden:document.getElementById('draw-hide'),borderWidth:document.getElementById('draw-width'),borderStyle:document.getElementById('draw-style'),fillColor:document.getElementById('draw-fill')};
 function styleSync(){const row=session.rows().find(r=>r.id===picker.value);for(const [key,el] of Object.entries(controls)){el.disabled=!row||!session.ready();const value=row?.style?.[key];if(el.type==='checkbox')el.checked=value===true;else if(document.activeElement!==el)el.value=value??({opacity:.12,extension:'none',text:'',borderWidth:1,borderStyle:'solid',fillColor:row?.color||'#2962ff'})[key];}}
 for(const [key,el] of Object.entries(controls))el.onchange=()=>{const value=el.type==='checkbox'?el.checked:['opacity','borderWidth'].includes(key)?Number(el.value):el.value;session.patch(picker.value,{style:{[key]:value}});sync();styleSync();};
 document.getElementById('draw-redo').onclick=()=>{session.redo();sync();};
 document.getElementById('draw-duplicate').onclick=()=>{const id=session.duplicate(picker.value);sync();if(id)picker.value=id;styleSync();};
 let frame=0,closed=false,lastGeometry=null,hover=null,drag=null,previewPoint=null,suppressClick=false;
 const local=e=>{const r=root.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
 function rectangleHit(row,p,handlesOnly=false){
  if(row.kind!=='rectangle'||row.style?.hidden)return null;
  const [a,b]=row.points.map(chart.project);if(!a||!b)return null;
  const xs=[a.x,b.x],ys=[a.y,b.y],mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
  if(row.id===picker.value&&!row.style?.locked){
   const handles=[...xs.flatMap((x,i)=>ys.map((y,j)=>({x,y,xi:i,yi:j}))),...xs.map((x,i)=>({x,y:my,xi:i,yi:null})),...ys.map((y,i)=>({x:mx,y,xi:null,yi:i}))];
   const h=handles.find(v=>Math.hypot(v.x-p.x,v.y-p.y)<=9);if(h)return h;
  }
  if(!handlesOnly&&p.x>=Math.min(...xs)-4&&p.x<=Math.max(...xs)+4&&p.y>=Math.min(...ys)-4&&p.y<=Math.max(...ys)+4)return {body:true};
  return null;
 }
 function hit(p){for(const row of session.rows().reverse()){const h=rectangleHit(row,p);if(h)return {row,h};}return null;}
 function pointerDown(e){
  if(e.button!==0||!session.ready())return;
  const p=local(e),a=chart.pointAt(p.x,p.y);if(!a)return;
  if(session.selected()){
   e.preventDefault();e.stopImmediatePropagation();suppressClick=true;session.add(a);previewPoint=null;sync();styleSync();chart.drawingNavigation(!session.selected());return;
  }
  const found=hit(p);
  if(!found){picker.value='';sync();styleSync();return;}
  e.preventDefault();e.stopImmediatePropagation();suppressClick=true;picker.value=found.row.id;sync();styleSync();
  if(found.row.style?.locked)return;
  drag={id:found.row.id,original:found.row.points.map(v=>({...v})),points:found.row.points.map(v=>({...v})),start:a,handle:found.h,pointer:e.pointerId};
  root.setPointerCapture?.(e.pointerId);chart.drawingNavigation(false);
 }
 function pointerMove(e){const p=local(e),a=chart.pointAt(p.x,p.y);
  if(drag){e.preventDefault();e.stopImmediatePropagation();if(!a)return;const {handle:h,original:o,start:s}=drag;const next=o.map(v=>({...v}));
   if(h.body){for(const v of next){v.time+=a.time-s.time;v.price+=a.price-s.price;}}
   else{if(h.xi!==null)next[h.xi].time=a.time;if(h.yi!==null)next[h.yi].price=a.price;}
   if(next.every(v=>v.time>0&&v.price>0))drag.points=next;
  }else{previewPoint=session.selected()?a:null;hover=session.selected()?null:hit(p);root.style.cursor=session.selected()?'crosshair':hover?'move':'';}
 }
 function endDrag(e,commit=true){if(!drag)return;const d=drag;drag=null;if(commit&&JSON.stringify(d.original)!==JSON.stringify(d.points))session.patch(d.id,{points:d.points});try{root.releasePointerCapture?.(d.pointer);}catch{}chart.drawingNavigation(!session.selected());sync();styleSync();if(e){e.preventDefault();e.stopImmediatePropagation();}}
 function pointerUp(e){endDrag(e);}
 function pointerCancel(e){endDrag(e,false);}
 function click(e){if(suppressClick){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();}}
 function keys(e){if(e.target?.matches?.('input,textarea,select,[contenteditable=true]'))return;
  if(e.key==='Escape'){endDrag(null,false);session.cancel();picker.value='';previewPoint=null;chart.drawingNavigation(true);sync();styleSync();}
  else if(e.key==='Delete'&&picker.value){session.erase(picker.value);sync();styleSync();}
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?session.redo():session.undo();sync();styleSync();}
 }
 root.addEventListener('pointerdown',pointerDown,true);root.addEventListener('pointermove',pointerMove,true);root.addEventListener('pointerup',pointerUp,true);root.addEventListener('pointercancel',pointerCancel,true);root.addEventListener('click',click,true);document.addEventListener('keydown',keys);
 function render(){
  if(closed)return;
  if(shownRevision!==session.revision()){sync();styleSync();}
  chart.drawingNavigation(!session.selected()&&!drag);
  const {width,height}=chart.paneBounds(),ratio=window.devicePixelRatio||1;
  if(width>0&&height>0&&ctx){
   const w=Math.round(width*ratio),h=Math.round(height*ratio);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;canvas.style.width=width+'px';canvas.style.height=height+'px';lastGeometry=null;}
   let rows=session.rows();if(drag)rows=rows.map(r=>r.id===drag.id?{...r,points:drag.points}:r);
   const anchors=session.anchors(),kind=session.selected();
   if(kind&&anchors.length===1&&previewPoint)rows.push({id:'preview',kind,points:[anchors[0],previewPoint],color:'#2962ff'});
   const geometry=JSON.stringify([width,height,ratio,picker.value,rows,rows.map(r=>r.points.map(chart.project))]);
   if(geometry!==lastGeometry){lastGeometry=geometry;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);drawChartGeometry(ctx,rows,chart.project,width,.12);
    const selected=rows.find(r=>r.id===picker.value&&r.kind==='rectangle'&&!r.style?.hidden&&!r.style?.locked);
    if(selected){const [a,b]=selected.points.map(chart.project);if(a&&b){ctx.setLineDash([]);ctx.fillStyle='#ffffff';ctx.strokeStyle='#2962ff';ctx.lineWidth=1.5;const xs=[a.x,(a.x+b.x)/2,b.x],ys=[a.y,(a.y+b.y)/2,b.y];for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(i!==1||j!==1){ctx.fillRect(xs[i]-4,ys[j]-4,8,8);ctx.strokeRect(xs[i]-4,ys[j]-4,8,8);}}}
   }
  }
  frame=requestAnimationFrame(render);
 }
 picker.addEventListener('change',styleSync);styleSync();
 frame=requestAnimationFrame(render);
 return {sync,dispose(){closed=true;cancelAnimationFrame(frame);root.removeEventListener('pointerdown',pointerDown,true);root.removeEventListener('pointermove',pointerMove,true);root.removeEventListener('pointerup',pointerUp,true);root.removeEventListener('pointercancel',pointerCancel,true);root.removeEventListener('click',click,true);document.removeEventListener('keydown',keys);canvas.remove();}};
}
const chart=createPineChart(document.getElementById('chart'));
const themeButton=document.getElementById('chart-theme'),recordButton=document.getElementById('record-mode');
let dark=false;try{dark=localStorage.getItem('psp-chart-theme')==='dark';}catch{}
function applyTheme(){document.body.dataset.theme=dark?'dark':'light';chart.theme(dark);themeButton.setAttribute('aria-pressed',String(dark));themeButton.textContent=dark?'Light':'Dark';try{localStorage.setItem('psp-chart-theme',dark?'dark':'light');}catch{}}
themeButton.onclick=()=>{dark=!dark;applyTheme();};applyTheme();
recordButton.onclick=()=>{const enabled=document.body.classList.toggle('recording');recordButton.setAttribute('aria-pressed',String(enabled));recordButton.textContent=enabled?'Exit recording':'Record';};
document.getElementById('chart-latest').onclick=()=>chart.latest();
document.getElementById('chart-fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{document.getElementById('chart-fullscreen').title='Fullscreen unavailable in this embedding';}};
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
const catalogue=globalThis.PSPBiquoteCore.createInstrumentCatalogue({load:signal=>feed.active(signal,{recent:true}),loadMetadata:(symbol,signal)=>feed.metadata(symbol,signal)});
const catalogueSearch=document.getElementById('instrument-search'),catalogueCategory=document.getElementById('instrument-category'),catalogueStatus=document.getElementById('catalogue-status'),catalogueRefresh=document.getElementById('catalogue-refresh');
// Read-only source identity. No comparative ranking is shown for the only eligible provider.
status.dataset.provider='biquote';
// Quote and price axis share the same observed display scale; provider tick size remains unknown.
const states={loading:'Switching…',connecting:'Connecting…',live:'Live',polling:'Live · 1s',snapshot:'Snapshot','market-closed':'Market closed','quote-only':'Quote only','connection-error':'Offline','history-error':'Data unavailable'};
let generation=0,metadataAbort=null,metadataSymbol=null,lastDisplayedPrice=null;
function clearMetadata(){metadataAbort?.abort();metadataAbort=null;metadataSymbol=null;delete price.dataset.providerPrecision;delete price.dataset.providerTickSize;price.dataset.metadataState='unknown';}
async function loadSelectedMetadata(){
 const selected=symbol.value,n=generation;
 if(!catalogue.get(selected)||metadataSymbol===selected)return;
 metadataAbort?.abort();const abort=new AbortController();metadataAbort=abort;metadataSymbol=selected;price.dataset.metadataState='loading';
 try{
  const entry=await catalogue.enrich(selected,abort.signal);
  if(abort.signal.aborted||n!==generation||symbol.value!==selected)return;
  price.dataset.metadataState='verified';if(entry.pricePrecision!=null){price.dataset.providerPrecision=String(entry.pricePrecision);chart.setMetadataPrecision(entry.pricePrecision);}
  if(entry.minimumIncrement!=null)price.dataset.providerTickSize=String(entry.minimumIncrement);
  if(Number.isFinite(lastDisplayedPrice))price.textContent=chart.formatPrice(lastDisplayedPrice);
 }catch{if(!abort.signal.aborted&&n===generation&&symbol.value===selected){price.dataset.metadataState='unavailable';metadataSymbol=null;}}
}
const displayedLabel=document.getElementById('displayed-timeframe');
const controller=createLiveChartController({feed,chart,onDisplay:d=>{displayedLabel.textContent=d.symbol+' · '+timeframe(d.resolution);displayedLabel.dataset.displayedResolution=d.resolution;displayedLabel.dataset.symbol=d.symbol;if(d.mode!=='refresh')displayedLabel.dataset.mode=d.mode;if(d.mode!=='refresh')drawingSession.open(d.symbol,d.resolution);drawingSession.setPending(false);drawingUI.sync();},onStatus:s=>{status.textContent=states[s.state]||s.state;if(['snapshot','connection-error','history-error'].includes(s.state)&&/^(Live indicative quote|Latest indicative quote)/.test(price.title))price.title='Last received quote (not live)';},onHistory:(state,coverage)=>{const el=document.getElementById('history-status');el.dataset.state=state;el.dataset.available=String(coverage.available);el.dataset.limit=String(coverage.limit);const count=coverage.available+' bars';el.textContent=state==='loading'?'Switching…':state==='unavailable'?'History unavailable':state==='gap'?count+' · delayed':count;el.title='Available chart candles: '+coverage.available+'; rolling provider window: '+coverage.limit+'. Count includes the current candle if present; continuity is not guaranteed.';},onDiagnostic:(kind,message)=>{status.title=kind+': '+String(message).slice(0,180);console.warn('PSP chart '+kind,message);},onQuote:q=>{if(q.provider)status.dataset.provider=q.provider;lastDisplayedPrice=q.mid;const formatted=chart.formatPrice(q.mid);if(price.textContent!==formatted)price.textContent=formatted;price.title=q.live?(q.transport==='rest'?'Latest indicative quote (1s polling)':'Live indicative quote'):(q.marketClosed?'Last market quote (market closed)':'Latest candle close (not live)');}});
const timeframeButtons=[...document.querySelectorAll('[data-resolution]')];
function syncTimeframeButtons(){for(const b of timeframeButtons)b.setAttribute('aria-pressed',String(b.dataset.resolution===resolution.value));}
for(const b of timeframeButtons)b.addEventListener('click',()=>{if(resolution.value===b.dataset.resolution)return;resolution.value=b.dataset.resolution;void open();});
document.getElementById('zoom-in').addEventListener('click',()=>chart.zoom(0.8));
document.getElementById('zoom-out').addEventListener('click',()=>chart.zoom(1.25));
document.getElementById('fit-chart').addEventListener('click',()=>chart.fit());
async function open(){const n=++generation;clearMetadata();lastDisplayedPrice=null;if(catalogue.snapshot().verifiedAt!==null&&(!catalogue.get(symbol.value)||catalogue.get(symbol.value).brokerActive===false)){controller.suspend();displayedLabel.textContent='—';delete displayedLabel.dataset.displayedResolution;drawingSession.setPending(true);price.textContent='—';status.textContent='Instrument unavailable';return;}syncTimeframeButtons();const previous=controller.displayed();if(!previous||previous.symbol!==symbol.value){displayedLabel.textContent='—';delete displayedLabel.dataset.symbol;delete displayedLabel.dataset.displayedResolution;drawingSession.open(symbol.value,resolution.value);price.textContent='—';}drawingSession.setPending(true);drawingUI.sync();error.textContent='';try{const work=controller.open(symbol.value,resolution.value);void loadSelectedMetadata();await work;}catch(e){if(n===generation)error.textContent='Feed unavailable. Use Reconnect to retry.';}}
symbol.onchange=resolution.onchange=document.getElementById('retry').onclick=open;
function renderCatalogue(){
 if(catalogue.snapshot().verifiedAt===null)return;
 const selected=symbol.value,rows=catalogue.search(catalogueSearch.value,catalogueCategory.value);
 const current=catalogue.get(selected);
 const priority=['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','BTCUSD','ETHUSD'];
 const ordered=[...rows.filter(x=>priority.includes(x.symbol)).sort((a,b)=>priority.indexOf(a.symbol)-priority.indexOf(b.symbol)),...rows.filter(x=>!priority.includes(x.symbol))];
 const options=ordered.slice(0,150).map(item=>{const option=new Option(item.symbol+' — '+item.description+(item.brokerActive===false?' (inactive)':''),item.symbol);option.disabled=item.brokerActive===false;return option;});
 if(selected&&!options.some(o=>o.value===selected)){const pinned=new Option(selected+(current?' (selected)':' (not listed)'),selected);pinned.disabled=!current||current.brokerActive===false;options.unshift(pinned);}
 symbol.replaceChildren(...options);if(selected)symbol.value=selected;
 catalogueStatus.textContent=rows.length+' matches'+(rows.length>150?' · first 150 shown':'')+' · Biquote recent catalogue';
 catalogueStatus.title='Listing verified '+new Date(catalogue.snapshot().verifiedAt).toISOString()+'; quoted within seven days is not live availability. Quote, history and streaming are separate.';
}
async function refreshCatalogue(){
 catalogueRefresh.disabled=true;
 try{await catalogue.refresh();renderCatalogue();if(!catalogue.get(symbol.value)||catalogue.get(symbol.value).brokerActive===false){generation++;clearMetadata();controller.suspend();displayedLabel.textContent='—';delete displayedLabel.dataset.displayedResolution;drawingSession.setPending(true);price.textContent='—';status.textContent='Instrument unavailable';}else{clearMetadata();void loadSelectedMetadata();}}
 catch{catalogueStatus.textContent=catalogue.snapshot().verifiedAt===null?'Catalogue unverified · existing symbols only':'Refresh failed · last valid listing';}
 finally{catalogueRefresh.disabled=false;}
}
catalogueSearch.addEventListener('input',renderCatalogue);
catalogueCategory.addEventListener('change',renderCatalogue);
catalogueRefresh.addEventListener('click',()=>void refreshCatalogue());
void refreshCatalogue();
const resumeChart=()=>controller.resume();
window.addEventListener('online',resumeChart);
let lastVisibleResume=0;const visibilityResume=()=>{if(!document.hidden&&Date.now()-lastVisibleResume>=5000){lastVisibleResume=Date.now();resumeChart();}};
document.addEventListener('visibilitychange',visibilityResume);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
window.addEventListener('pagehide',()=>{window.removeEventListener('online',resumeChart);document.removeEventListener('visibilitychange',visibilityResume);clearMetadata();catalogue.dispose();drawingSession.close();drawingUI.dispose();controller.dispose();void feed.dispose();chart.dispose();},{once:true});
open();
}catch(e){status.textContent='Chart unavailable';error.textContent='Chart dependencies could not load. Reopen this tab to retry.';}
})();