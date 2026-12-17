// Indicators shared with this account. Their script and calculation stay on the server: this module relays requests,
// keeps the account's own choice of indicators and input values in this browser, and shows the settings window.
import {renderInputSettings} from '/development/pine-workspace/indicator-settings.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createProtectedRelay({call,requestPine,post,isCurrent,owner,storage,doc}){
 const key='psp-protected-indicators-v1:'+owner,jobs=new Map(),meta=new Map();let closed=false,shared=[],saved=[],dialog=null;
 const live=()=>!closed&&isCurrent();
 function save(){try{storage.setItem(key,JSON.stringify(saved));}catch{/* the choice then lasts until the page closes */}}
 function load(){try{const v=JSON.parse(storage.getItem(key)??'[]');return Array.isArray(v)?v.filter(x=>x&&UUID.test(x.id)&&x.inputs&&typeof x.inputs==='object'&&!Array.isArray(x.inputs)).slice(0,10).map(x=>({id:x.id,inputs:x.inputs})):[];}catch{return [];}}
 const show=item=>requestPine('protected-apply',{id:'protected:'+item.id,protected:item.id,name:shared.find(s=>s.id===item.id)?.title??'Indicator',input_overrides:item.inputs});
 async function start(){try{const r=await call({op:'list'},AbortSignal.timeout(15000));if(!live()||!Array.isArray(r.body?.indicators))return;shared=r.body.indicators.filter(i=>UUID.test(i?.id)&&typeof i.title==='string');if(!shared.length)return;await requestPine('protected-list',{items:shared});saved=load().filter(x=>shared.some(i=>i.id===x.id));for(const item of saved)if(live())await show(item);}catch{/* the chart works without shared indicators */}}
 async function run(m){
  if(!Number.isSafeInteger(m.id)||jobs.size>=12||!m.query||!UUID.test(m.query.id))return;const ctl=new AbortController(),{id,symbol,resolution,inputs,tag}=m.query;jobs.set(m.id,ctl);let out;
  try{const r=await call({op:'run',id,symbol,resolution,inputs,...(tag?{tag}:{})},AbortSignal.any([ctl.signal,AbortSignal.timeout(60000)]));if(r.status===200){if(r.body.inputs)meta.set(id,r.body.inputs);out={ok:true,result:{tag:r.body.tag,...(r.body.result?{result:r.body.result}:{})}};}else{if(r.status===403){saved=saved.filter(x=>x.id!==id);save();}out={ok:false,denied:r.status===403,error:typeof r.body?.error==='string'?r.body.error:'Indicator unavailable'};}}
  catch{out={ok:false,error:'Indicator server not reachable. It retries by itself.'};}
  finally{jobs.delete(m.id);}
  if(live()&&!ctl.signal.aborted)post({type:'psp-protected-result',id:m.id,...out});
 }
 function settings(id){
  const item=saved.find(x=>x.id===id),defs=meta.get(id);if(!item||!defs)return;dialog?.remove();const values={...item.inputs},el=(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n;};
  const box=dialog=el('dialog'),fields=el('div'),note=el('p'),row=el('div'),ok=el('button','Apply'),reset=el('button','Defaults'),cancel=el('button','Cancel');box.className='protected-settings';box.setAttribute('aria-label','Indicator settings');box.style.cssText='width:min(440px,94vw);max-height:84vh;overflow:auto;border:1px solid #2a2e39;border-radius:8px;background:#131722;color:#d1d4dc;padding:16px';fields.className='pine-settings-fields';fields.style.cssText='display:grid;gap:10px;margin:12px 0';row.style.cssText='display:flex;gap:8px;justify-content:flex-end';note.setAttribute('role','status');for(const b of [ok,reset,cancel]){b.type='button';b.style.minHeight='36px';}
  const draw=()=>{fields.replaceChildren();renderInputSettings(fields,defs,values,{onChange(k,v){values[k]=v;note.textContent='';},onError(message){note.textContent=message;}});};draw();
  reset.onclick=()=>{for(const k of Object.keys(values))delete values[k];draw();};cancel.onclick=()=>box.close();ok.onclick=()=>{item.inputs={...values};save();box.close();void show(item).catch(()=>{});};box.onclose=()=>{box.remove();if(dialog===box)dialog=null;};
  row.append(reset,cancel,ok);box.append(el('strong',(shared.find(s=>s.id===id)?.title??'Indicator')+' settings'),fields,note,row);doc.body.append(box);box.showModal();
 }
 function message(m){
  if(m.type==='psp-protected-request'){void run(m);return true;}
  if(m.type==='psp-protected-cancel'){jobs.get(m.id)?.abort();return true;}
  if(m.type==='psp-protected-add'){if(shared.some(i=>i.id===m.id)){if(!saved.some(x=>x.id===m.id)){if(saved.length>=10)return true;saved.push({id:m.id,inputs:{}});save();}void show(saved.find(x=>x.id===m.id)).catch(()=>{});}return true;}
  if(m.type==='psp-protected-legend-action'){const id=String(m.id).replace(/^protected:/,'');if(m.action==='settings')settings(id);else if(m.action==='remove'){saved=saved.filter(x=>x.id!==id);save();void requestPine('remove',{id:'protected:'+id}).catch(()=>{});}return true;}
  return false;
 }
 return {start,message,close(){closed=true;for(const c of jobs.values())c.abort();jobs.clear();meta.clear();shared=[];saved=[];dialog?.remove();dialog=null;}};
}
