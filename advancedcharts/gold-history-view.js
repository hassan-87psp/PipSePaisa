(()=>{'use strict';
 const nonce=location.hash.slice(1),status=document.getElementById('status'),resolution=document.getElementById('resolution'),older=document.getElementById('older'),retry=document.getElementById('retry');
 if(!/^[a-zA-Z0-9-]{20,80}$/.test(nonce)||window.parent===window||!window.LightweightCharts){status.textContent='Historical chart unavailable';return;}
 const chart=LightweightCharts.createChart(document.getElementById('chart'),{autoSize:true,timeScale:{timeVisible:true,secondsVisible:false},layout:{attributionLogo:true}});
 const series=chart.addSeries(LightweightCharts.CandlestickSeries,{upColor:'#089981',downColor:'#f23645',borderVisible:false,wickUpColor:'#089981',wickDownColor:'#f23645'});
 const MAX_CANDLES=100000,PAGE_SIZE=1000;
 let rows=[],cursor=null,sequence=0,pending=null,done=false,applying=false;
 function send(reset=false){
  if(pending||applying||(!reset&&(done||rows.length>=MAX_CANDLES)))return;
  const id=++sequence,query={symbol:'XAUUSD',resolution:resolution.value,limit:reset?PAGE_SIZE:Math.min(PAGE_SIZE,MAX_CANDLES-rows.length),...(!reset&&cursor?{before:cursor}:{})};
  const timeout=setTimeout(()=>{if(pending?.id!==id)return;pending=null;status.textContent='Historical request timed out. Retry.';older.disabled=done||!cursor;retry.disabled=resolution.disabled=false;},32000);
  pending={id,reset,timeout,query};older.disabled=retry.disabled=resolution.disabled=true;status.textContent='Loading historical candles…';
  parent.postMessage({type:'psp-gold-history-request',nonce,id,query},'*');
 }
 function result(event){
  if(event.source!==parent||!['https://www.pipsepaisa.com','https://pipsepaisa.com'].includes(event.origin)||event.data?.nonce!==nonce||event.data.type!=='psp-gold-history-result'||event.data.id!==pending?.id)return;
  const request=pending;clearTimeout(request.timeout);pending=null;retry.disabled=resolution.disabled=false;
  if(!event.data.ok){status.textContent=String(event.data.error||'Historical archive unavailable').slice(0,140);older.disabled=done||!cursor;return;}
  applying=true;
  try{
   const page=event.data.page;if(page.resolution!==request.query.resolution||page.priceBasis!=='bid'||page.live!==false||!Array.isArray(page.bars)||page.bars.length>request.query.limit)throw Error();
   const incoming=page.bars.map(b=>({time:b.time/1000,open:b.open,high:b.high,low:b.low,close:b.close}));
   if(incoming.some((b,i)=>!Number.isSafeInteger(b.time)||b.time<=0||(i&&b.time<=incoming[i-1].time)||![b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)))throw Error();
   if(!request.reset&&incoming.length&&(!rows.length||incoming.at(-1).time>=rows[0].time))throw Error();
   if(page.nextBefore!==(incoming[0]?.time*1000||null))throw Error();
   const range=chart.timeScale().getVisibleLogicalRange();
   const nextRows=request.reset?incoming:[...incoming,...rows];
   if(nextRows.length>MAX_CANDLES)throw Error();
   series.setData(nextRows);
   rows=nextRows;cursor=page.nextBefore;done=!incoming.length||rows.length>=MAX_CANDLES;
   if(request.reset&&rows.length)chart.timeScale().fitContent();
   else if(range&&incoming.length)chart.timeScale().setVisibleLogicalRange({from:range.from+incoming.length,to:range.to+incoming.length});
   status.textContent=rows.length?rows.length.toLocaleString()+' candles · '+new Date(rows[0].time*1000).toISOString().slice(0,10)+' to '+new Date(rows.at(-1).time*1000).toISOString().slice(0,10)+(rows.length>=MAX_CANDLES?' · 100,000 candle session limit reached':done?' · no older candles returned':''):'No approved candles available';
   older.disabled=done||!cursor;
  }catch{status.textContent='Invalid historical response';older.disabled=true;}finally{applying=false;}
 }
 window.addEventListener('message',result);
 older.onclick=()=>send();retry.onclick=()=>send(true);
 resolution.onchange=()=>{rows=[];cursor=null;done=false;series.setData([]);send(true);};
 chart.timeScale().subscribeVisibleLogicalRangeChange(range=>{if(range&&range.from<20&&rows.length&&!pending&&!applying&&!done&&cursor)send();});
 send(true);
})();