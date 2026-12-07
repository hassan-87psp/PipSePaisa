(()=>{'use strict';
const CAP=100000,MAX_FILE_BYTES=32*1024*1024,MAX_DECODED_BYTES=80*1024*1024,MAX_INPUT=500000;
const widths=Object.freeze({'1':60,'5':300,'15':900,'60':3600,'240':14400,'D':86400});
function parseEVGoldFiles(texts,resolution){
 const width=widths[resolution];if(!width||!Array.isArray(texts)||!texts.length||texts.length>4)throw Error('Select one to four files of the same timeframe.');
 const seen=new Map();let total=0;
 for(const text of texts){if(typeof text!=='string'||text.length>MAX_DECODED_BYTES)throw Error('File exceeds size limit.');
  const data=JSON.parse(text);if(!Array.isArray(data)||!data.length)throw Error('Expected EV Trading Labs JSON candle array.');
  for(const raw of data){if(++total>MAX_INPUT)throw Error('Too many input rows. Select fewer years.');
   const [time,open,high,low,close]=Array.isArray(raw)?raw:[raw?.ts,raw?.o,raw?.h,raw?.l,raw?.c];
   if(!Number.isSafeInteger(time)||time<Date.UTC(2003,0,1)/1000||time>Math.floor(Date.now()/1000)||time%width||![open,high,low,close].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<1000000)||high<Math.max(open,low,close)||low>Math.min(open,high,close))throw Error('Invalid UTC timestamp, timeframe or bid OHLC.');
   const row={time,open,high,low,close},prior=seen.get(time);
   if(prior&&['open','high','low','close'].some(k=>prior[k]!==row[k]))throw Error('Conflicting duplicate candle.');
   seen.set(time,row);
  }
 }
 const all=[...seen.values()].sort((a,b)=>a.time-b.time);
 return {rows:all.slice(-CAP),unique:all.length,duplicates:total-all.length};
}
async function readLocalFile(file){
 if(file.size>MAX_FILE_BYTES)throw Error('File exceeds 32 MB compressed limit.');
 let stream=file.stream();
 if(file.name.toLowerCase().endsWith('.gz')){if(!globalThis.DecompressionStream)throw Error('Unzip the file locally and select the JSON.');stream=stream.pipeThrough(new DecompressionStream('gzip'));}
 const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_DECODED_BYTES)throw Error('Uncompressed file exceeds limit.');text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
Object.defineProperty(globalThis,'PSPLocalGoldHistory',{value:Object.freeze({parseEVGoldFiles}),configurable:false,writable:false});
const toggle=document.getElementById('local-import-toggle');if(!toggle||!globalThis.LightweightCharts)return;
const box=document.getElementById('local-history'),files=document.getElementById('local-files'),tf=document.getElementById('local-timeframe'),load=document.getElementById('local-load'),status=document.getElementById('local-status'),confirm=document.getElementById('local-confirm'),remote=document.getElementById('chart');
let chart=null,series=null,generation=0,timestamps=null;
const nav=document.createElement('div');nav.style.cssText='display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 10px';
const dateLabel=document.createElement('label');dateLabel.textContent='Go to UTC date/time ';
const dateInput=document.createElement('input');dateInput.type='datetime-local';dateInput.id='local-go-date';dateInput.step='60';dateLabel.append(dateInput);nav.append(dateLabel);
function navButton(id,text){const b=document.createElement('button');b.id=id;b.type='button';b.textContent=text;nav.append(b);return b;}
const go=navButton('local-date-go','Go'),oldest=navButton('local-date-oldest','Oldest'),latest=navButton('local-date-latest','Latest');
const navStatus=document.createElement('span');navStatus.id='local-date-status';navStatus.setAttribute('role','status');nav.append(navStatus);status.before(nav);
function setNavigationEnabled(enabled){for(const e of [dateInput,go,oldest,latest])e.disabled=!enabled;if(!enabled){dateInput.value='';dateInput.removeAttribute('min');dateInput.removeAttribute('max');navStatus.textContent='';}}
function formatDate(t){return new Date(t*1000).toISOString().slice(0,16);}
function jumpTo(index){if(!timestamps?.length||!chart)return;const count=timestamps.length;const current=chart.timeScale().getVisibleLogicalRange();const span=Math.min(count-1,Math.max(10,Math.min(500,Math.round(current?current.to-current.from:120))));const from=Math.max(0,Math.min(count-1-span,index-Math.floor(span/2)));chart.timeScale().setVisibleLogicalRange({from,to:Math.min(count-1,from+span)});dateInput.value=formatDate(timestamps[index]);navStatus.textContent='Selected candle: '+new Date(timestamps[index]*1000).toISOString();}
function findNearest(t){let lo=0,hi=timestamps.length-1;while(lo<hi){const mid=Math.floor((lo+hi)/2);if(timestamps[mid]<t)lo=mid+1;else hi=mid;}return lo>0&&t-timestamps[lo-1]<=timestamps[lo]-t?lo-1:lo;}
go.onclick=()=>{if(!timestamps?.length)return;const t=Date.parse(dateInput.value+'Z')/1000;if(!Number.isFinite(t)||t<timestamps[0]||t>timestamps[timestamps.length-1]){navStatus.textContent='Requested UTC date is outside available imported history.';return;}jumpTo(findNearest(t));};
dateInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go.click();}});
oldest.onclick=()=>jumpTo(0);latest.onclick=()=>jumpTo((timestamps?.length??1)-1);setNavigationEnabled(false);
toggle.onclick=()=>{generation++;const show=box.hidden;box.hidden=!show;remote.hidden=show;for(const id of ['status','resolution','older','retry'])document.getElementById(id).hidden=show;document.querySelector('footer').hidden=show;toggle.textContent=show?'Back to server archive':'Private file history';if(show&&!chart){chart=LightweightCharts.createChart(document.getElementById('local-chart'),{autoSize:true,timeScale:{timeVisible:true,secondsVisible:false},layout:{attributionLogo:true}});series=chart.addSeries(LightweightCharts.CandlestickSeries,{upColor:'#089981',downColor:'#f23645',borderVisible:false,wickUpColor:'#089981',wickDownColor:'#f23645'});}if(!show){files.value='';confirm.checked=false;if(chart)chart.remove();chart=null;series=null;timestamps=null;setNavigationEnabled(false);status.textContent='No files imported.';load.disabled=false;}};
load.onclick=async()=>{if(!confirm.checked){status.textContent='Confirm the files are permitted XAUUSD data of the selected timeframe.';return;}const n=++generation,selected=[...files.files],resolution=tf.value;if(!selected.length||selected.length>4){status.textContent='Select one to four annual files.';return;}load.disabled=true;status.textContent='Reading private local files…';try{const texts=[];for(const f of selected){texts.push(await readLocalFile(f));if(n!==generation)return;}const result=parseEVGoldFiles(texts,resolution);if(n!==generation)return;series.setData(result.rows);timestamps=Float64Array.from(result.rows,r=>r.time);setNavigationEnabled(true);dateInput.min=formatDate(timestamps[0]);dateInput.max=formatDate(timestamps[timestamps.length-1]);navStatus.textContent='Available: '+formatDate(timestamps[0])+' to '+formatDate(timestamps[timestamps.length-1])+' UTC';chart.timeScale().fitContent();status.textContent=result.rows.length.toLocaleString()+' displayed / '+result.unique.toLocaleString()+' unique candles · '+resolution+' · UTC · bid · private, historical only';}catch(e){if(n===generation)status.textContent='Import rejected: '+String(e.message).slice(0,140);}finally{if(n===generation)load.disabled=false;}};
})();