// The premium indicator library of the chart. Scripts and calculation stay on the server: this module lists what the account may use,
// sends access requests, relays calculations, applies the account's own style to the returned drawings and stores its settings.
import {renderInputSettings} from '../development/pine-workspace/indicator-settings.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,HEX=/^#[0-9a-f]{6}$/i;
export const TIMEFRAMES=[['1','1m'],['2','2m'],['3','3m'],['5','5m'],['10','10m'],['15','15m'],['20','20m'],['30','30m'],['45','45m'],['60','1h'],['120','2h'],['180','3h'],['240','4h'],['360','6h'],['480','8h'],['720','12h'],['D','1D'],['W','1W'],['M','1M']];
const GROUPS={boxes:['Zones',['bgcolor','border_color','text_color']],lines:['Lines',['color']],labels:['Labels',['color','textcolor']],shapes:['Markers',[]],tables:['Panels',null],fills:['Fills',null],linefills:['Line fills',['color']],polylines:['Shapes',['line_color','fill_color']],backgrounds:['Background',null],barColors:['Candle colours',null]};
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function cleanSettings(v){
 const s=plain(v)?v:{},inputs={},plots={},groups={};for(const [k,x] of Object.entries(plain(s.inputs)?s.inputs:{}).slice(0,250))if(typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x)||typeof x==='string'&&x.length<=2000)inputs[k]=x;
 for(const [k,x] of Object.entries(plain(s.plots)?s.plots:{}).slice(0,64))if(plain(x))plots[k]={...(x.visible===false?{visible:false}:{}),...(HEX.test(x.color)?{color:x.color}:{}),...([1,2,3,4].includes(x.width)?{width:x.width}:{})};
 for(const [k,x] of Object.entries(plain(s.groups)?s.groups:{}))if(Object.hasOwn(GROUPS,k)&&plain(x))groups[k]={...(x.visible===false?{visible:false}:{}),...(Number.isInteger(x.opacity)&&x.opacity>=0&&x.opacity<100?{opacity:x.opacity}:{})};
 return {inputs,plots,groups,hidden:(Array.isArray(s.hidden)?s.hidden:[]).filter(r=>TIMEFRAMES.some(t=>t[0]===r))};
}
const fade=(c,o)=>typeof c!=='string'||!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c)?c:c.slice(0,7)+Math.round((c.length>7?parseInt(c.slice(7),16):255)*o/100).toString(16).padStart(2,'0');
// Display choices only: numbers and positions of the result are never changed.
export function styled(result,settings,resolution){
 const off=settings.hidden.includes(resolution),out={...result};
 out.plots=result.plots.map(p=>{const s=off?{visible:false}:settings.plots[p.id]??{},q={...p};if(s.visible===false)q.display=0;if(s.width)q.width=s.width;if(s.color){q.color=s.color;delete q.colors;}return q;});
 if(off)out.candles=[];
 for(const [k,[,colors]] of Object.entries(GROUPS)){const s=settings.groups[k]??{};if(off||s.visible===false){out[k]=[];continue;}if(s.opacity===undefined||!colors)continue;out[k]=k==='shapes'?result.shapes.map(x=>({...x,marks:x.marks.map(m=>({...m,color:fade(m.color,s.opacity)}))})):result[k].map(o=>({...o,...Object.fromEntries(colors.map(c=>[c,fade(o[c],s.opacity)]))}));}
 // Box captions are indicator labels too; hide their text without hiding the zone.
 if(!off&&settings.groups.labels?.visible===false)out.boxes=out.boxes.map(box=>box.text?{...box,text:''}:box);
 return out;
}
const STATES={open:['Add to Chart','add'],approved:['Add to Chart','add'],locked:['Request Access','request'],pending:['Pending Approval',null],expired:['Request Access','request'],rejected:['Not approved',null],revoked:['Access ended',null]},NOTES={expired:'Your access has expired.',rejected:'Your request was not approved.',revoked:'An administrator ended your access.'};
const pagePreviewId=globalThis.crypto?.randomUUID?.();
const previewSlot='psp-p-plus-preview-on-chart',getIndicator='/eaindicator/?apply=p-plus-matrix-pro-mt5';
export function createProtectedRelay({offered=true,call,rpc,scripts,runScript,requestPine,post,isCurrent,doc}){
 const jobs=new Map(),meta=new Map(),shown=new Map(),offers=new Set(),timers=new Map(),cutoffs=new Map(),ended=new Set();let banner=null;let closed=false,library=[],own=[],active=new Map(),dialog=null,loaded=0,notice='';
 const live=()=>!closed&&isCurrent(),usable=r=>r.state==='open'||r.state==='approved',titleOf=id=>library.find(r=>r.id===id)?.title??'Indicator';
 async function refresh(){const [rows,mine,available]=await Promise.all([offered?rpc('psp_protected_library_v1',{}):[],scripts().catch(()=>[]),offered&&pagePreviewId?rpc('psp_premium_preview_offer_v1',{}).catch(()=>[]):[]]);if(!live())return;library=(Array.isArray(rows)?rows:[]).filter(r=>UUID.test(r?.id)&&typeof r.title==='string'&&Object.hasOwn(STATES,r.state));offers.clear();if(Array.isArray(available))for(const id of available)if(UUID.test(id))offers.add(id);own=mine;loaded=Date.now();for(const id of [...active.keys()])if(!library.some(r=>r.id===id&&(usable(r)||offers.has(id))))drop(id);await publish();}
 function publish(){
  const row=r=>{const on=active.has(r.id),[button,action]=on?['On chart',null]:offers.has(r.id)&&!usable(r)?ended.has(r.id)?['Get Access','request']:['Try P+','add']:STATES[r.state];return {id:r.id,title:r.title,state:r.state,locked:!usable(r),note:[notice&&notice.id===r.id?notice.text:NOTES[r.state],r.description,r.category].filter(Boolean).join(' · ').slice(0,400),button,action};};
  return requestPine('library',{items:{scripts:own.map(s=>({id:s.id,title:s.name,state:'own',locked:false,note:'Private to you. Edit it in the Pine Editor.',button:s.enabled?'On chart':'Add to Chart',action:s.enabled?null:'script'})),...(offered?{premium:library.map(row),approved:library.filter(r=>r.state==='approved').map(row)}:{})}}).catch(()=>{});
 }
 const show=id=>requestPine('protected-apply',{id:'protected:'+id,protected:id,name:titleOf(id),input_overrides:active.get(id).inputs});
 const store=(id,on)=>rpc('psp_protected_indicator_preferences_v1',{p_indicator:id,p_settings:on?active.get(id):null,p_on_chart:on});
 function clearClock(id){clearTimeout(timers.get(id));timers.delete(id);}
 function remember(id){try{id?doc.defaultView.sessionStorage.setItem(previewSlot,id):doc.defaultView.sessionStorage.removeItem(previewSlot);}catch{}}
 function remembered(){try{return doc.defaultView.sessionStorage.getItem(previewSlot);}catch{return null;}}
 function showOffer(id){
  banner?.remove();
  const box=banner=doc.createElement('aside');box.setAttribute('role','status');
  box.style.cssText='position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:10010;width:max-content;max-width:90vw;display:flex;align-items:center;flex-wrap:wrap;gap:10px;background:#1c1e25;color:white;padding:12px;border:1px solid #444;border-radius:8px;font:14px system-ui';
  const msg=doc.createElement('span');msg.textContent='Request access to use P+.';
  const link=doc.createElement('a');link.textContent='Get Access';link.href=getIndicator;link.style.color='#ffba81';
  const close=doc.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>{drop(id);remember(null);box.remove();if(banner===box)banner=null;};
  box.append(msg,link,close);doc.body.append(box);
 }
 function expire(id){if(!active.has(id)||ended.has(id))return;ended.add(id);drop(id);if(live()){showOffer(id);void publish();}}
 function arm(id,ms){const end=Math.min(cutoffs.get(id)??Infinity,performance.now()+ms);cutoffs.set(id,end);clearClock(id);if(end<=performance.now()){expire(id);return false;}timers.set(id,setTimeout(()=>expire(id),end-performance.now()));return true;}
 function drop(id){clearClock(id);active.delete(id);meta.delete(id);shown.delete(id);if(dialog?.dataset.indicator===id)dialog.close();void requestPine('remove',{id:'protected:'+id}).catch(()=>{});}
 async function start(){try{await refresh();for(const r of library)if(live()&&usable(r)&&r.on_chart===true&&active.size<10){active.set(r.id,cleanSettings(r.settings));await show(r.id);}const saved=library.find(r=>r.id===remembered()&&offers.has(r.id)&&!usable(r));if(live()&&saved&&active.size<10){active.set(saved.id,cleanSettings(saved.settings));await show(saved.id);}if(live())await publish();}catch{/* the chart works without the library */}}
 async function act(id,action){
  notice='';try{
   if(action==='script')await runScript(id);
   else if(action==='request'&&offers.has(id)){if(live())doc.defaultView.location.assign(getIndicator);return;}
   else if(action==='request'){const state=await rpc('psp_protected_indicator_request_v1',{p_indicator:id});const r=library.find(x=>x.id===id);if(r&&Object.hasOwn(STATES,state))r.state=state;}
   else if(action==='add'){const r=library.find(x=>x.id===id&&(usable(x)||offers.has(id)));if(!r||ended.has(id)&&!usable(r))return;if(active.size>=10)throw Error('Ten indicators are already on the chart.');if(!active.has(id))active.set(id,cleanSettings(r.settings));await show(id);if(usable(r))await store(id,true);else remember(id);}
  }catch(e){notice={id,text:action==='add'&&active.has(id)?'On the chart, but this choice could not be saved.':e?.message==='Ten indicators are already on the chart.'?e.message:'This did not work. Please try again.'};}
  if(live()){if(action==='add'&&!notice)return publish();const keep=notice;await refresh().catch(()=>publish());if(keep){notice=keep;await publish();}}
 }
 async function run(m){
  if(!Number.isSafeInteger(m.id)||jobs.size>=12||!m.query||!UUID.test(m.query.id)||!active.has(m.query.id))return;const ctl=new AbortController(),{id,symbol,resolution,tag}=m.query;jobs.set(m.id,ctl);let out;
  const preview=offers.has(id)&&!library.some(x=>x.id===id&&usable(x));
  const send=withTag=>call({op:'run',id,symbol,resolution,inputs:active.get(id).inputs,...(preview?{previewPage:pagePreviewId}:{}),...(withTag&&tag?{tag}:{})},AbortSignal.any([ctl.signal,AbortSignal.timeout(60000)]));
  try{
   let r=await send(true);
   // A new version can rename or remove an input. Only the choices that still exist are kept.
   if(r.status===400&&Array.isArray(r.body?.inputs)&&active.has(id)){const s=active.get(id),defs=r.body.inputs;s.inputs=Object.fromEntries(Object.entries(s.inputs).filter(([k,v])=>{const d=defs.find(x=>x.key===k);return d&&typeof v===typeof d.def&&(!d.options||d.options.includes(v));}));void store(id,true).catch(()=>{});r=await send(false);}
   if(r.status===200&&active.has(id)){if(preview&&Number.isFinite(r.body.previewRemainingMs)&&!arm(id,r.body.previewRemainingMs))return;if(r.body.inputs)meta.set(id,r.body.inputs);if(r.body.result)shown.set(id,r.body.result);out={ok:true,result:{tag:r.body.tag,...(r.body.result?{result:styled(r.body.result,active.get(id),resolution)}:{})}};}
   else out={ok:false,denied:r.status===403,error:typeof r.body?.error==='string'?r.body.error:'Indicator unavailable'};
  }catch{out={ok:false,error:'Indicator server not reachable. It retries by itself.'};}
  finally{jobs.delete(m.id);}
  if(!live()||ctl.signal.aborted||ended.has(id))return;post({type:'psp-protected-result',id:m.id,...out});if(out.denied){if(preview){expire(id);return;}active.delete(id);meta.delete(id);shown.delete(id);if(dialog?.dataset.indicator===id)dialog.close();void refresh().catch(()=>{});}
 }
 // Inputs, Style and Visibility of one indicator. Nothing changes before Apply.
 function settings(id){
  if(!active.has(id))return;dialog?.remove();const draft=structuredClone(active.get(id)),light=doc.body.dataset.theme==='light',line=light?'#e1e4e8':'#30343b',el=(tag,text,css)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(css)n.style.cssText=css;return n;};
  const box=dialog=el('dialog','','width:min(460px,96vw);max-height:86vh;overflow:auto;border:1px solid '+line+';border-radius:8px;padding:0;font:13px system-ui,sans-serif;'+(light?'background:#fff;color:#22262c':'background:#15171b;color:#e5e7eb')),tabs=el('div','','display:flex;gap:4px;padding:0 10px;border-bottom:1px solid '+line),body=el('div','','display:grid;gap:10px;padding:14px;min-height:150px;align-content:start'),note=el('p','','margin:0;padding:0 14px;min-height:18px;color:#d97706'),foot=el('div','','display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;border-top:1px solid '+line);
  box.className='protected-settings';box.dataset.indicator=id;box.setAttribute('aria-label',titleOf(id)+' settings');box.style.colorScheme=light?'light':'dark';tabs.setAttribute('role','tablist');note.setAttribute('role','status');
  const button=(text,run,main)=>{const b=el('button',text,'min-height:38px;padding:0 14px;border-radius:5px;cursor:pointer;font:inherit;border:1px solid '+(main?'#a34b0c':line)+';'+(main?'background:#a34b0c;color:#fff':'background:transparent;color:inherit'));b.type='button';b.onclick=run;return b;};
  const row=(text,...fields)=>{const r=el('div','','display:flex;align-items:center;gap:10px;min-height:38px;flex-wrap:wrap'),n=el('span',text,'flex:1;min-width:110px');r.append(n,...fields);return r;},field=(type,label,value,change,extra={})=>{const i=el('input');i.type=type;i.setAttribute('aria-label',label);if(type==='checkbox'){i.checked=value;i.style.cssText='width:20px;height:20px';}else i.value=value;Object.assign(i,extra);i.onchange=()=>change(type==='checkbox'?i.checked:i.value);return i;};
  const views={
   Inputs(){const host=el('div','','display:grid;gap:10px'),defs=meta.get(id);if(!defs)return body.append(el('p','The settings appear after the first calculation.'));renderInputSettings(host,defs,draft.inputs,{onChange(k,v){draft.inputs[k]=v;note.textContent='';},onError(text){note.textContent=text;}});for(const l of host.querySelectorAll('label'))l.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:38px';body.append(defs.length?host:el('p','This indicator has no inputs.'));},
   Style(){const r=shown.get(id);
    for(const p of r?.plots??[]){if(!p.display)continue;const s=draft.plots[p.id]??={};const width=el('select');width.setAttribute('aria-label',p.title+' width');for(const n of [1,2,3,4])width.add(new Option(n+' px',String(n)));width.value=String(s.width??Math.min(4,Math.max(1,Math.round(p.width))));width.onchange=()=>{s.width=Number(width.value);};body.append(row(p.title,field('color',p.title+' colour',s.color??String(p.color).slice(0,7),v=>{s.color=v;}),width,field('checkbox','Show '+p.title,s.visible!==false,v=>{if(v)delete s.visible;else s.visible=false;})));}
    for(const [k,[name,colors]] of Object.entries(GROUPS)){if(k!=='labels'&&!r?.[k]?.length)continue;const s=draft.groups[k]??={};body.append(row(name,...(colors&&r?.[k]?.length?[field('range',name+' opacity',String(s.opacity??100),v=>{if(Number(v)<100)s.opacity=Number(v);else delete s.opacity;},{min:'0',max:'100',title:'Opacity'})]:[]),field('checkbox','Show '+name,s.visible!==false,v=>{if(v)delete s.visible;else s.visible=false;})));}
    if(!body.childElementCount)body.append(el('p','Nothing is drawn on this timeframe.'));},
   Visibility(){body.append(el('p','Show this indicator on:','margin:0'));const grid=el('div','','display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:6px');for(const [r,name] of TIMEFRAMES){const l=el('label','','display:flex;align-items:center;gap:8px;min-height:38px');l.append(field('checkbox',name,!draft.hidden.includes(r),v=>{draft.hidden=draft.hidden.filter(x=>x!==r);if(!v)draft.hidden.push(r);}),name);grid.append(l);}body.append(grid);}};
  function open(name){for(const b of tabs.children){const on=b.textContent===name;b.setAttribute('aria-selected',String(on));b.style.boxShadow=on?'inset 0 -2px #d97706':'none';}body.replaceChildren();note.textContent='';views[name]();}
  for(const name of Object.keys(views)){const b=el('button',name,'background:transparent;border:0;color:inherit;font:inherit;padding:12px 10px;cursor:pointer');b.type='button';b.setAttribute('role','tab');b.onclick=()=>open(name);tabs.append(b);}
  foot.append(button('Defaults',()=>{Object.assign(draft,cleanSettings({}));open(tabs.querySelector('[aria-selected=true]').textContent);}),button('Cancel',()=>box.close()),button('Apply',async()=>{note.textContent='';if(!active.has(id)){box.close();return;}active.set(id,cleanSettings(draft));void show(id).catch(()=>{});try{await store(id,true);box.close();}catch{note.textContent='Applied on this chart, but not saved. Please try again.';}},true));
  box.onclose=()=>{box.remove();if(dialog===box)dialog=null;};box.append(el('strong',titleOf(id)+' settings','display:block;padding:14px 14px 6px;font-size:15px'),tabs,body,note,foot);doc.body.append(box);open('Inputs');box.showModal();
 }
 function message(m){
  if(m.type==='psp-protected-request')void run(m);
  else if(m.type==='psp-protected-cancel')jobs.get(m.id)?.abort();
  else if(m.type==='psp-library'){if(m.action===undefined){if(Date.now()-loaded>3000)void refresh().catch(()=>{});}else if(UUID.test(m.id)&&['add','request','script'].includes(m.action))void act(m.id,m.action);}
  else if(m.type==='psp-protected-legend-action'){const id=String(m.id).replace(/^protected:/,'');if(m.action==='settings')settings(id);else if(m.action==='remove'&&active.has(id)){drop(id);if(remembered()===id)remember(null);const r=library.find(x=>x.id===id);void store(id,false).catch(()=>{}).then(()=>refresh()).catch(()=>{});if(r)r.on_chart=false;void publish();}}
 }
 return {start,message,refresh,close(){closed=true;for(const id of timers.keys())clearClock(id);banner?.remove();for(const c of jobs.values())c.abort();jobs.clear();meta.clear();shown.clear();active=new Map();library=own=[];dialog?.remove();dialog=null;}};
}
