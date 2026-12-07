(()=>{'use strict';
 const nonce=location.hash.slice(1),status=document.getElementById('status'),resolution=document.getElementById('resolution'),older=document.getElementById('older'),retry=document.getElementById('retry');
 if(!/^[a-zA-Z0-9-]{20,80}$/.test(nonce)||window.parent===window||!window.LightweightCharts){status.textContent='Historical chart unavailable';return;}
 const chart=LightweightCharts.createChart(document.getElementById('chart'),{autoSize:true,localization:{locale:'en-US'},timeScale:{timeVisible:true,secondsVisible:false},layout:{attributionLogo:true}});
 const themeButton=document.getElementById('history-theme');function themeOptions(){const dark=document.body.dataset.theme==='dark';return {layout:{background:{color:dark?'#131722':'#ffffff'},textColor:dark?'#d1d4dc':'#131722',attributionLogo:true},grid:{vertLines:{color:dark?'#2a2e39':'#f0f3fa'},horzLines:{color:dark?'#2a2e39':'#f0f3fa'}},rightPriceScale:{borderColor:dark?'#2a2e39':'#e0e3eb'},timeScale:{borderColor:dark?'#2a2e39':'#e0e3eb'}};}
 function applyTheme(dark){document.body.dataset.theme=dark?'dark':'light';if(themeButton){themeButton.setAttribute('aria-pressed',String(dark));themeButton.textContent=dark?'Light theme':'Dark theme';}chart.applyOptions(themeOptions());window.dispatchEvent(new Event('psp-history-theme'));}
 Object.defineProperty(globalThis,'PSPHistoryThemeOptions',{value:themeOptions,configurable:false,writable:false});
 if(themeButton)themeButton.onclick=()=>applyTheme(document.body.dataset.theme!=='dark');
 applyTheme(new URLSearchParams(location.search).get('theme')==='dark');
 const series=chart.addSeries(LightweightCharts.CandlestickSeries,{upColor:'#089981',downColor:'#f23645',borderVisible:false,wickUpColor:'#089981',wickDownColor:'#f23645'});
 const MAX_CANDLES=100000,PAGE_SIZE=1000;
 let rows=[],cursor=null,sequence=0,pending=null,done=false,applying=false,cached=null;
 const PREFETCH_EDGE=200,LOAD_EDGE=20;
 function send(reset=false,prefetch=false){
  if(applying||(!reset&&(done||rows.length>=MAX_CANDLES)))return;
  if(pending){if(!reset&&!prefetch&&pending.prefetch){pending.prefetch=false;older.disabled=true;status.textContent='Loading historical candles…';}return;}
  if(reset)cached=null;
  else if(cached){if(!prefetch){const page=cached;cached=null;applyPage(page.incoming,page.cursor,false);}return;}
  const id=++sequence,query={symbol:'XAUUSD',resolution:resolution.value,limit:reset?PAGE_SIZE:Math.min(PAGE_SIZE,MAX_CANDLES-rows.length),...(!reset&&cursor?{before:cursor}:{})};
  const timeout=setTimeout(()=>{if(pending?.id!==id)return;const silent=pending.prefetch;pending=null;if(!silent)status.textContent='Historical request timed out. Retry.';older.disabled=done||!cursor;retry.disabled=resolution.disabled=false;},32000);
  pending={id,reset,timeout,query,prefetch};retry.disabled=resolution.disabled=true;older.disabled=!prefetch;if(!prefetch)status.textContent='Loading historical candles…';
  parent.postMessage({type:'psp-gold-history-request',nonce,id,query},'*');
 }
 function result(event){
  if(event.source!==parent||!['https://www.pipsepaisa.com','https://pipsepaisa.com'].includes(event.origin)||event.data?.nonce!==nonce||event.data.type!=='psp-gold-history-result'||event.data.id!==pending?.id)return;
  const request=pending;clearTimeout(request.timeout);pending=null;retry.disabled=resolution.disabled=false;
  if(!event.data.ok){if(!request.prefetch)status.textContent=String(event.data.error||'Historical archive unavailable').slice(0,140);older.disabled=done||!cursor;return;}
  try{
   const page=event.data.page;if(page.resolution!==request.query.resolution||page.priceBasis!=='bid'||page.live!==false||!Array.isArray(page.bars)||page.bars.length>request.query.limit)throw Error();
   const incoming=page.bars.map(b=>({time:b.time/1000,open:b.open,high:b.high,low:b.low,close:b.close}));
   if(incoming.some((b,i)=>!Number.isSafeInteger(b.time)||b.time<=0||(i&&b.time<=incoming[i-1].time)||![b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)))throw Error();
   if(!request.reset&&incoming.length&&(!rows.length||incoming.at(-1).time>=rows[0].time))throw Error();
   if(page.nextBefore!==(incoming[0]?.time*1000||null))throw Error();
   if(request.prefetch){cached={incoming,cursor:page.nextBefore};older.disabled=done||!cursor;return;}
   applyPage(incoming,page.nextBefore,request.reset);
  }catch{if(!request.prefetch)status.textContent='Invalid historical response';older.disabled=done||!cursor;}
 }
 function applyPage(incoming,nextCursor,reset){
  applying=true;
  try{
   const range=chart.timeScale().getVisibleLogicalRange();
   const nextRows=reset?incoming:[...incoming,...rows];
   if(nextRows.length>MAX_CANDLES)throw Error();
   series.setData(nextRows);
   rows=nextRows;cursor=nextCursor;done=!incoming.length||rows.length>=MAX_CANDLES;
   if(reset&&rows.length)chart.timeScale().fitContent();
   else if(range&&incoming.length)chart.timeScale().setVisibleLogicalRange({from:range.from+incoming.length,to:range.to+incoming.length});
   status.textContent=rows.length?rows.length.toLocaleString()+' candles · '+new Date(rows[0].time*1000).toISOString().slice(0,10)+' to '+new Date(rows.at(-1).time*1000).toISOString().slice(0,10)+(rows.length>=MAX_CANDLES?' · 100,000 candle session limit reached':done?' · no older candles returned':''):'No approved candles available';
   older.disabled=done||!cursor;
  }catch{status.textContent='Invalid historical response';older.disabled=true;}finally{applying=false;}
 }
 window.addEventListener('message',result);
 older.onclick=()=>send();retry.onclick=()=>send(true);
 resolution.onchange=()=>{if(pending||applying)return;cached=null;rows=[];cursor=null;done=false;series.setData([]);send(true);};
 chart.timeScale().subscribeVisibleLogicalRangeChange(range=>{if(!range||!rows.length||applying||done||!cursor)return;if(range.from<LOAD_EDGE)send();else if(range.from<PREFETCH_EDGE)send(false,true);});
 send(true);
})();