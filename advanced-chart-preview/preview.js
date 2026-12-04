(()=>{'use strict';
const status=document.getElementById('status'),error=document.getElementById('error'),price=document.getElementById('price'),symbol=document.getElementById('symbol'),resolution=document.getElementById('resolution');
try{
// Biquote public read-only feed. Never send user identity or indicator code to this service.
const intervals=Object.freeze({'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','D':'1d'});
const durations={'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000};
const base='https://biquote.io';
function symbolName(symbol){if(typeof symbol!=='string'||! /^[A-Z0-9._-]{1,32}$/.test(symbol))throw new Error('Invalid symbol');return symbol;}
function timeframe(resolution){if(!Object.hasOwn(intervals,resolution))throw new Error('Unsupported timeframe');return intervals[resolution];}
function bar(row,interval){
 const openTime=Date.parse(row.openTime),{open,high,low,close}=row;
 const volume=row.tickVolume;
 if(!Number.isSafeInteger(openTime)||![open,high,low,close,volume].every(Number.isFinite)||low<=0||low>Math.min(open,close)||high<Math.max(open,close)||volume<0)throw new Error('Invalid provider candle');
 return {openTime,closeTime:openTime+durations[interval]-1,open,high,low,close,volume,isOpen:row.isOpen===true};
}
function normalizeTick(row,symbol){
 if(!row||row.symbol!==symbol)return null;
 const {bid,ask}=row,time=Date.parse(row.time);
 if(![bid,ask,time].every(Number.isFinite)||bid<=0||ask<bid)return null;
 return {symbol,time,bid,ask,mid:(bid+ask)/2};
}
function createBiquoteFeed({fetcher=fetch,signalR}={}){
 async function json(path,signal){
  const res=await fetcher(base+path,{signal,credentials:'omit',cache:'no-store',redirect:'error'});
  if(!res.ok)throw new Error('Biquote request failed: '+res.status);
  return res.json();
 }
 async function active(signal){
  const rows=await json('/api/active',signal);
  if(!Array.isArray(rows))throw new Error('Invalid symbol catalogue');
  return rows.filter(x=>typeof x.name==='string'&&/^[A-Z0-9._-]{1,32}$/.test(x.name)).map(x=>({symbol:x.name,description:String(x.description||x.name),type:String(x.type||'')}));
 }
 async function candles(symbol,resolution,count=500,signal){
  symbolName(symbol);const interval=timeframe(resolution);
  if(!Number.isInteger(count)||count<1||count>1000)throw new Error('Invalid candle count');
  const data=await json('/api/'+encodeURIComponent(symbol)+'/ohlc?'+new URLSearchParams({interval,limit:String(count)}),signal);
  if(data.symbol!==symbol||data.interval!==interval||!Array.isArray(data.bars))throw new Error('Unexpected history response');
  const unique=new Map();for(const row of data.bars){const c=bar(row,interval);if(unique.has(c.openTime))throw new Error('Duplicate provider candle');unique.set(c.openTime,c);}
  return [...unique.values()].sort((a,b)=>a.openTime-b.openTime);
 }
 async function subscribe(symbol,{onTick,onStatus=()=>{},onResync=()=>{}}){
  symbolName(symbol);if(!signalR)throw new Error('SignalR client unavailable');
  const connection=new signalR.HubConnectionBuilder().withUrl(base+'/hubs/tick',{withCredentials:false}).withAutomaticReconnect([0,2000,10000,30000]).build();
  let closed=false,last=-Infinity;
  connection.on('ReceiveTick',raw=>{if(closed)return;const tick=normalizeTick(raw,symbol);if(!tick||tick.time<last)return;last=tick.time;onTick(tick);});
  connection.onreconnecting(()=>{if(!closed)onStatus('reconnecting');});
  connection.onreconnected(async()=>{if(closed)return;try{await connection.invoke('Subscribe',[symbol]);await onResync();if(!closed)onStatus('connected');}catch{if(!closed)onStatus('error');}});
  connection.onclose(()=>{if(!closed)onStatus('disconnected');});
  try{await connection.start();await connection.invoke('Subscribe',[symbol]);onStatus('connected');}
  catch(e){closed=true;await connection.stop().catch(()=>{});throw e;}
  return async()=>{if(closed)return;closed=true;await connection.stop();};
 }
 return {active,candles,subscribe};
}
// Mid-price candle aggregation, no synthetic bars across gaps.
function applyTick(previous,tick,resolution){
 const interval=timeframe(resolution),width=durations[interval],openTime=Math.floor(tick.time/width)*width;
 if(previous&&openTime<previous.openTime)return previous;
 if(!previous||openTime>previous.openTime)return {openTime,closeTime:openTime+width-1,open:tick.mid,high:tick.mid,low:tick.mid,close:tick.mid,volume:1,isOpen:true};
 return {...previous,high:Math.max(previous.high,tick.mid),low:Math.min(previous.low,tick.mid),close:tick.mid,volume:previous.volume+1,isOpen:true};
}

// Controllable chart adapter. No market-data provider or script execution is embedded here.
const {createChart,CandlestickSeries,LineSeries}=window.LightweightCharts;
const palette=['#f59e0b','#38bdf8','#a78bfa','#22c55e','#f472b6'];
function createPineChart(root){
  const chart=createChart(root,{autoSize:true,localization:{locale:'en-US'},layout:{background:{color:'#10151f'},textColor:'#d1d5db',attributionLogo:true},grid:{vertLines:{color:'#202838'},horzLines:{color:'#202838'}},timeScale:{timeVisible:true,secondsVisible:false}});
  const candleSeries=chart.addSeries(CandlestickSeries);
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
    candleSeries.setData(values);lastTime=values.at(-1)?.time??-Infinity;chart.timeScale().fitContent();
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
  function onAnchor(fn){const cb=p=>{if(!p.point||typeof p.time!=='number')return;const price=candleSeries.coordinateToPrice(p.point.y);if(Number.isFinite(price)&&price>0)fn({time:p.time,price});};chart.subscribeClick(cb);return ()=>chart.unsubscribeClick(cb);}
  function paneBounds(){return {width:chart.timeScale().width(),height:Math.max(0,root.clientHeight-chart.timeScale().height())};}
  return {setCandles,updateCandle,add,remove,dispose,project,onAnchor,paneBounds,layerCount:()=>active.size};
}

// Internal integration controller. Price display is indicative; history may use mixed provider sources.
// Live candles are locally estimated from midpoint ticks, reconciled with provider history on reconnect.
function createLiveChartController({feed,chart,onStatus=()=>{},onQuote=()=>{},now=Date.now,staleMs=15000}){
 let session=null,disposed=false;
 function current(s){return !disposed&&session===s&&!s.abort.signal.aborted;}
 function status(s,state){if(current(s))onStatus({state,symbol:s.symbol,resolution:s.resolution});}
 async function close(s){
  if(!s)return;s.abort.abort();clearInterval(s.watch);
  if(s.stop)await s.stop().catch(()=>{});
 }
 function tick(s,q){
  if(!current(s)||q.symbol!==s.symbol||!Number.isFinite(q.time)||!Number.isFinite(q.mid))return;
  if(q.time<s.lastTick||q.time>now()+10000||now()-q.time>staleMs)return;
  if(s.loading){if(s.pending.length>=5000){s.overflow=true;s.pending.shift();}s.pending.push(q);return;}
  s.lastTick=q.time;s.received=now();const prior=s.rows.at(-1);
  // Do not mutate provider history with ticks older than the current bar.
  const next=applyTick(prior,q,s.resolution);
  if(next!==prior){
   if(prior&&next.openTime===prior.openTime)s.rows[s.rows.length-1]=next;
   else{s.rows.push(next);if(s.rows.length>1000)s.rows.shift();}
   chart.updateCandle(next);
  }
  onQuote({symbol:s.symbol,mid:q.mid,bid:q.bid,ask:q.ask,providerTime:q.time,ageMs:now()-q.time});
  status(s,'live');
 }
 async function refresh(s){
  if(!current(s))return;
  s.loading=true;s.pending=[];s.overflow=false;
  status(s,'syncing');
  const started=now();
  try{
   const rows=await feed.candles(s.symbol,s.resolution,500,s.abort.signal);
   if(!current(s))return;
   if(!rows.length||s.overflow)throw new Error('Incomplete history window');
   s.rows=rows.slice(-1000);s.lastTick=-Infinity;chart.setCandles(s.rows);
   const pending=s.pending.filter(q=>q.time>=started).sort((a,b)=>a.time-b.time);
   s.pending=[];s.loading=false;
   status(s,'awaiting-tick');
   for(const q of pending)tick(s,q);
  }catch(e){if(!current(s))return;s.loading=false;s.pending=[];status(s,'history-error');throw e;}
 }
 async function open(symbol,resolution){
  if(disposed)throw new Error('Controller closed');
  const old=session;const s={symbol,resolution,abort:new AbortController(),rows:[],pending:[],loading:true,overflow:false,lastTick:-Infinity,received:0,stop:null,watch:null};
  session=s;await close(old);
  if(!current(s))return;
  chart.setCandles([]);status(s,'connecting');
  try{
   const stop=await feed.subscribe(symbol,{onTick:q=>tick(s,q),onStatus:v=>{if(v==='reconnecting'||v==='disconnected'||v==='error'){s.loading=true;s.pending=[];status(s,v);}},onResync:()=>refresh(s)});
   if(!current(s)){await stop();return;}s.stop=stop;
   await refresh(s);
   if(!current(s))return;
   s.watch=setInterval(()=>{if(!s.loading&&(!s.received||now()-s.received>staleMs))status(s,'stale-or-market-closed');},1000);
  }catch(e){if(current(s)){status(s,'error');await close(s);throw e;}}
 }
 function candles(){return session?.rows.map(c=>({...c}))||[];}
 async function dispose(){if(disposed)return;disposed=true;const old=session;session=null;await close(old);}
 return {open,candles,dispose};
}

const chart=createPineChart(document.getElementById('chart'));
const feed=createBiquoteFeed({signalR:window.signalR});
const states={connecting:'Connecting…',syncing:'Loading history…','awaiting-tick':'Awaiting live tick',live:'Live',reconnecting:'Reconnecting…',disconnected:'Disconnected',error:'Connection error','history-error':'History unavailable','stale-or-market-closed':'No recent ticks / market closed'};
let generation=0;
const controller=createLiveChartController({feed,chart,onStatus:s=>{status.textContent=states[s.state]||s.state;},onQuote:q=>{price.textContent=q.mid.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6});}});
async function open(){const n=++generation;price.textContent='—';error.textContent='';try{await controller.open(symbol.value,resolution.value);}catch(e){if(n===generation)error.textContent='Feed unavailable. Use Reconnect to retry.';}}
symbol.onchange=resolution.onchange=document.getElementById('retry').onclick=open;
feed.active(AbortSignal.timeout(10000)).then(rows=>{const names=new Set([...symbol.options].map(x=>x.value));for(const item of rows.sort((a,b)=>a.symbol.localeCompare(b.symbol))){if(!names.has(item.symbol)){symbol.add(new Option(item.symbol,item.symbol));names.add(item.symbol);}}}).catch(()=>{});
window.addEventListener('pagehide',()=>{controller.dispose();chart.dispose();},{once:true});
open();
}catch(e){status.textContent='Chart unavailable';error.textContent='Chart dependencies could not load. Reopen this tab to retry.';}
})();