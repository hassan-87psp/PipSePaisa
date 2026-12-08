// Compact bounded-memory cache for authorized server history pages.
// Source identity is explicit. No local imports, synthetic bars or persistent browser storage.
const stride=5;
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
function validateKey(key){if(typeof key!=='string'||!key||key.length>512)throw Error('Invalid history identity');}
export function createPagedHistoryStore({maxPages=64,pageSize=1000,windowSize=12000}={}){
 if(!Number.isInteger(maxPages)||maxPages<2||maxPages>128||!Number.isInteger(pageSize)||pageSize<1||pageSize>1000||!Number.isInteger(windowSize)||windowSize<1||windowSize>12000||windowSize>maxPages*pageSize)throw Error('Invalid cache bounds');
 let identity=null,generation=0,sequence=0;const pages=new Map();
 const row=(a,i)=>({time:a[i*stride],open:a[i*stride+1],high:a[i*stride+2],low:a[i*stride+3],close:a[i*stride+4]});
 const reset=key=>{validateKey(key);identity=key;generation++;pages.clear();return generation;};
 const dispose=()=>{identity=null;generation++;pages.clear();};
 function put({key,epoch,before,bars,refresh=false,evict='lru'}){
  if(identity===null||key!==identity||epoch!==generation)return false;
  if(!['lru','oldest','newest'].includes(evict)||!Number.isSafeInteger(before)||!Array.isArray(bars)||bars.length<1||bars.length>pageSize)throw Error('Invalid server page');
  const data=new Float64Array(bars.length*stride);let last=-Infinity;
  for(let i=0;i<bars.length;i++){const b=bars[i];if(!Number.isSafeInteger(b?.time)||b.time<=0||b.time>=before||b.time<=last||![b.open,b.high,b.low,b.close].every(positive)||b.high<Math.max(b.open,b.low,b.close)||b.low>Math.min(b.open,b.high,b.close))throw Error('Invalid page candle');last=b.time;data.set([b.time,b.open,b.high,b.low,b.close],i*stride);}
  const first=data[0],end=data[data.length-stride];
  if(refresh&&(!pages.has(before)||first>pages.get(before).first||end<pages.get(before).last))throw Error('Refresh removed verified candle');
  // Check exact overlapping observations, but reject differently shaped pages to preserve bounded windows.
  for(const [cursor,p] of pages){if(first>p.last||end<p.first)continue;
   if(cursor!==before)throw Error('Conflicting or overlapping history page');
   if(refresh){
    let j=0;
    for(let i=0;i<p.data.length;i+=stride){
     while(j<data.length&&data[j]<p.data[i])j+=stride;
     if(j>=data.length||Array.from(p.data.subarray(i,i+stride)).some((v,k)=>v!==data[j+k]))throw Error('Refresh removed or changed verified candle');
    }
   }else if(p.data.length!==data.length||p.data.some((v,i)=>v!==data[i]))throw Error('Conflicting or overlapping history page');
  }
  pages.set(before,{data,first,last:end,touched:++sequence});
  while(pages.size>maxPages){let drop=null;for(const [cursor,p] of pages)if(drop===null||(evict==='newest'?cursor>drop:evict==='oldest'?cursor<drop:p.touched<pages.get(drop).touched))drop=cursor;pages.delete(drop);}
  return true;
 }
 function window({key,epoch,start,end}){
  if(identity===null||key!==identity||epoch!==generation)return null;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<start)throw Error('Invalid history window');
  const selected=[...pages.values()].filter(p=>p.last>=start&&p.first<=end).sort((a,b)=>a.first-b.first);
  const rows=[];let clipped=false;
  for(const p of selected){p.touched=++sequence;let lo=0,hi=p.data.length/stride;while(lo<hi){const m=(lo+hi)>>>1;if(p.data[m*stride]<start)lo=m+1;else hi=m;}
   for(let i=lo;i<p.data.length/stride&&p.data[i*stride]<=end;i++){if(rows.length===windowSize){clipped=true;break;}rows.push(row(p.data,i));}if(clipped)break;}
  return {rows,clipped,continuityGuaranteed:false};
 }
 return Object.freeze({reset,dispose,put,window,pageRanges:()=>[...pages.entries()].map(([before,p])=>({before,first:p.first,last:p.last,count:p.data.length/stride})),stats:()=>({identity,generation,pages:pages.size,rows:[...pages.values()].reduce((n,p)=>n+p.data.length/stride,0),bytes:[...pages.values()].reduce((n,p)=>n+p.data.byteLength,0)})});
}
