const arities=Object.freeze({"trendline":2,"rectangle":2,"fibonacci":2,"horizontal":1,"vertical":1,"horizontal-ray":1,"ray":2,"extended":2,"ellipse":2,"triangle":3,"channel":3,"fib-extension":3,"price-label":1,"text":1,"arrow":2,"price-range":2,"date-range":2,"date-price-range":2,"long-position":3,"short-position":3,"crossline":1,"circle":2,"rotated-rectangle":3,"fib-time-zones":2,"fib-fan":2,"pitchfork":3,"info-line":2,"trend-angle":2,"disjoint-channel":3,"flat-channel":3,"regression-trend":2,"fib-channel":3,"fib-circles":2,"fib-spiral":2,"fib-arcs":2,"fib-wedge":3,"fib-trend-time":3,"fib-pitchfan":3,"gann-box":2,"gann-fan":2,"schiff-pitchfork":3,"modified-schiff":3,"gann-square":2,"inside-pitchfork":3,"gann-fixed-square":2,"elliott-impulse":6,"elliott-correction":4,"elliott-triangle":6,"elliott-double":4,"elliott-triple":6,"xabcd-pattern":5,"abcd-pattern":4,"cypher-pattern":5,"head-shoulders":7,"three-drives":6,"arc":3,"curve":3,"double-curve":4,"brush":0,"highlighter":0,"polygon":0,"polyline":0,"path":0,"note":1,"anchored-text":2,"callout":2,"flag":1,"pin":1,"bars-pattern":3,"ghost-projection":3,"forecast":2});
const kinds=new Set(Object.keys(arities));
const resolutions=new Set(['1','2','3','5','10','15','20','30','45','60','120','180','240','360','480','720','D','W','M']);
// Long/short position settings: only known fields inside their limits are stored; everything else falls back to the chart default.
export function positionSettings(v){
 const out={};if(!v||typeof v!=='object'||Array.isArray(v))return out;
 const number=(x,max)=>Number.isFinite(x)&&x>0&&x<=max;
 if(number(v.account,1e12))out.account=v.account;
 if(v.riskMode==='money'&&number(v.risk,1e12)){out.riskMode='money';out.risk=v.risk;}else if(v.riskMode!=='money'&&number(v.risk,100))out.risk=v.risk;
 if(number(v.lot,1e9))out.lot=v.lot;if(number(v.leverage,1e5))out.leverage=v.leverage;
 if(Number.isInteger(v.precision)&&v.precision>=0&&v.precision<=8)out.precision=v.precision;
 for(const k of ['targetColor','stopColor'])if(/^#[0-9a-fA-F]{6}$/.test(v[k]||''))out[k]=v[k];
 for(const k of ['priceLabels','always','compact'])if(typeof v[k]==='boolean')out[k]=v[k];
 return out;
}
const positions=new Set(['long-position','short-position']);
// Fibonacci levels of one drawing: value, colour and whether it is shown.
export function fibStyle(v){const out={};if(!v||typeof v!=='object')return out;if(Array.isArray(v.levels))out.levels=v.levels.slice(0,24).filter(l=>l&&Number.isFinite(l.value)&&Math.abs(l.value)<=100).map(l=>({value:l.value,color:/^#[0-9a-fA-F]{6}$/.test(l.color||'')?l.color:'#787b86',on:l.on!==false}));if(['both','level','price','none'].includes(v.levelLabels))out.levelLabels=v.levelLabels;for(const k of ['oneColor','reverse'])if(v[k]===true)out[k]=true;return out;}
export function textFormat(v,anchor=false){const out={};if(!v||typeof v!=='object')return out;if(['system-ui','Arial','Georgia','monospace'].includes(v.fontFamily))out.fontFamily=v.fontFamily;for(const k of ['bold','italic','wrap'])if(typeof v[k]==='boolean')out[k]=v[k];if(Number.isFinite(v.textWidth))out.textWidth=Math.round(Math.max(60,Math.min(600,v.textWidth)));if(anchor&&Array.isArray(v.screenAnchor)&&v.screenAnchor.length===2&&v.screenAnchor.every(n=>Number.isFinite(n)&&n>=0&&n<=1))out.screenAnchor=v.screenAnchor.slice();return out;}
function drawingStyle(value,kind){
 if(value==null)return undefined;
 if(typeof value!=='object'||Array.isArray(value))throw Error('Invalid drawing style');
 const color=v=>/^#[0-9a-fA-F]{6}$/.test(v||'')?v:undefined;
 return {fillColor:color(value.fillColor),opacity:Number.isFinite(value.opacity)?Math.max(0,Math.min(1,value.opacity)):positions.has(kind)?.16:.12,borderWidth:[1,2,3,4].includes(value.borderWidth)?value.borderWidth:1,borderStyle:['solid','dashed','dotted'].includes(value.borderStyle)?value.borderStyle:'solid',extension:['none','left','right','both'].includes(value.extension)?value.extension:'none',text:typeof value.text==='string'?value.text.slice(0,1000):'',locked:value.locked===true,hidden:value.hidden===true,...(Array.isArray(value.visibleResolutions)?{visibleResolutions:[...new Set(value.visibleResolutions.filter(r=>resolutions.has(r)))]}:{}),...(typeof value.name==='string'?{name:value.name.slice(0,60)}:{}),...(typeof value.groupName==='string'?{groupName:value.groupName.trim().slice(0,40)}:{}),...(['text','price-label','note','anchored-text','callout'].includes(kind)?textFormat(value,kind==='anchored-text'):{}),...(value.textColor!=null?{textColor:color(value.textColor)}:{}),...(value.textSize!=null?{textSize:[8,10,12,14,16,18,20,24,28,32,36,48].includes(value.textSize)?value.textSize:12}:{}),...(value.textAlign!=null?{textAlign:['left','center','right'].includes(value.textAlign)?value.textAlign:'center'}:{}),...(value.fillVisible!=null?{fillVisible:value.fillVisible!==false}:{}),...(value.borderVisible!=null?{borderVisible:value.borderVisible!==false}:{}),...(typeof value.priceLabels==='boolean'?{priceLabels:value.priceLabels}:{}),...(value.borderOpacity!=null?{borderOpacity:Number.isFinite(value.borderOpacity)?Math.max(0,Math.min(1,value.borderOpacity)):1}:{}),...(positions.has(kind)&&Object.keys(positionSettings(value.position)).length?{position:positionSettings(value.position)}:{}),...(kind.startsWith('fib')?fibStyle(value):{})};
}
function point(p){if(!p||!Number.isSafeInteger(p.time)||p.time<=0||!Number.isFinite(p.price)||p.price<=0)throw new Error('Invalid drawing point');return {time:p.time,price:p.price};}
export function validateDrawings(rows){
 if(!Array.isArray(rows)||rows.length>200)throw new Error('Drawing limit exceeded');
 const ids=new Set();
 return rows.map(row=>{
  if(!row||typeof row.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(row.id)||ids.has(row.id)||!kinds.has(row.kind))throw new Error('Invalid drawing');
  ids.add(row.id);
  if(!Array.isArray(row.points)||(arities[row.kind]===0?(row.points.length<(row.kind==='polygon'?3:2)||row.points.length>128):row.points.length!==arities[row.kind]))throw new Error('Invalid drawing anchors');
  return {id:row.id,kind:row.kind,points:row.points.map(point),color:/^#[0-9a-fA-F]{6}$/.test(row.color||'')?row.color:'#f59e0b',...(row.style==null?{}:{style:drawingStyle(row.style,row.kind)})};
 });
}
export function createDrawingStore(client){
 async function identity(){const {data,error}=await client.auth.getUser();if(error||!data?.user?.id||data.user.is_anonymous)throw new Error('Sign in required');return data.user.id;}
 function key(symbol,resolution){if(!/^[A-Z0-9._-]{1,32}$/.test(symbol)||!resolutions.has(resolution))throw new Error('Invalid chart key');return {symbol,resolution};}
 async function load(symbol,resolution){
  const fields=key(symbol,resolution),uid=await identity();
  const {data,error}=await client.from('psp_private_chart_drawings').select('drawings').eq('user_id',uid).eq('symbol',fields.symbol).eq('resolution',fields.resolution).maybeSingle();
  if(error)throw new Error('Drawing load failed');if(await identity()!==uid)throw new Error('Account changed');return validateDrawings(data?.drawings||[]);
 }
 async function save(symbol,resolution,drawings,expectedOwner){
  const fields=key(symbol,resolution),uid=await identity();if(uid!==expectedOwner)throw new Error('Account changed');
  const {error}=await client.from('psp_private_chart_drawings').upsert({...fields,user_id:uid,drawings:validateDrawings(drawings),updated_at:new Date().toISOString()},{onConflict:'user_id,symbol,resolution'});
  if(error)throw new Error('Drawing save failed');if(await identity()!==uid)throw new Error('Account changed');
 }
 return {identity,load,save};
}
export function createDrawingWorkspace({store,render,onStatus=()=>{}}){
 let active=null,closed=false,epoch=0,transitioning=false;
 async function open(symbol,resolution){
  const request=++epoch;transitioning=true;const previous=active;
  // Do not silently discard queued saves when the same owner changes timeframe.
  if(previous){await previous.queue;if(closed||request!==epoch)return;if(previous.failed){transitioning=false;onStatus('unsaved');throw new Error('Previous chart has unsaved drawings');}}
  active=null;render([]);onStatus('loading');
  const owner=await store.identity(),rows=await store.load(symbol,resolution);
  if(closed||request!==epoch)return;
  if(await store.identity()!==owner)throw new Error('Account changed');
  if(closed||request!==epoch)return;
  active={symbol,resolution,owner,rows,queue:Promise.resolve(),failed:false};transitioning=false;render(rows);onStatus('saved');
 }
 async function replace(rows){
  if(closed||!active||transitioning)throw new Error('Drawing workspace not ready');
  const s=active;const next=validateDrawings(rows);s.rows=next;render(next);onStatus('saving');
  const job=s.queue.then(async()=>{
   if(closed||active!==s)throw new Error('Workspace changed before save');
   if(await store.identity()!==s.owner)throw new Error('Account changed');
   if(closed||active!==s)throw new Error('Workspace changed before save');
   await store.save(s.symbol,s.resolution,next,s.owner);s.failed=false;
   if(!closed&&active===s)onStatus('saved');
  });
  s.queue=job.catch(()=>{s.failed=true;if(!closed&&active===s)onStatus('unsaved');});
  return job;
 }
 async function flush(){const s=active;if(!s)return;await s.queue;if(s.failed)throw new Error('Drawing save failed');}
 function rows(){return validateDrawings(active?.rows||[]);}
 function dispose(){closed=true;epoch++;active=null;render([]);}
 return {open,replace,rows,flush,dispose};
}
