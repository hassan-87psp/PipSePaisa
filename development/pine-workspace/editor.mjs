// Not wired into production until licensing, data and security acceptance.
import {describePineInputs} from './pine-input-schema.mjs';
export function mountPineEditor(root,{workspace,getCandles,restoreOnMount=true,initialRecords=null}){
  const parseInputs=text=>{try{return JSON.parse(text||'{}');}catch(e){throw Error('Pine inputs must be valid JSON');}};
  let selected=null,busy=false,disposed=false;
  const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
  const title=node('h2','My Private Indicators'), privacy=node('p','Only your account can access your saved scripts.');
  const list=node('select'), name=node('input'), source=node('textarea'), status=node('p');
  const inputLabel=node('label','Pine inputs (advanced, optional)'),inputValues=node('textarea');inputValues.rows=3;inputValues.setAttribute('aria-label','Pine input overrides');inputValues.placeholder='{"Length":20,"Show levels":true}';inputLabel.append(inputValues);
  const settings=node('fieldset'),legend=node('legend','Indicator inputs');settings.append(legend);
  function renderSettings(){
   settings.replaceChildren(legend);
   let overrides;try{overrides=parseInputs(inputValues.value);}catch{return;}
   for(const def of describePineInputs(source.value)){
    const label=node('label',def.title),field=def.options?node('select'):node('input');field.setAttribute('aria-label',def.title);field.dataset.pineInput='true';
    if(def.options){for(const [i,v] of def.options.entries())field.add(new Option(String(v),String(i)));field.value=String(def.options.indexOf(overrides[def.title]??def.value));}
    else if(def.type==='bool'){field.type='checkbox';field.checked=overrides[def.title]??def.value;}
    else {field.type=def.type==='color'?'color':['int','float'].includes(def.type)?'number':'text';field.value=String(overrides[def.title]??def.value);if(Number.isFinite(def.min))field.min=String(def.min);if(Number.isFinite(def.max))field.max=String(def.max);if(field.type==='number')field.step=String(def.step??(def.type==='int'?1:'any'));}
    field.disabled=busy;
    field.onchange=()=>{try{const next=parseInputs(inputValues.value);if(!next||typeof next!=='object'||Array.isArray(next))throw Error('Invalid inputs');if(!field.checkValidity())throw Error('Input outside allowed range');const value=def.options?def.options[Number(field.value)]:def.type==='bool'?field.checked:field.type==='number'?field.valueAsNumber:field.value;if(value===undefined||typeof value==='number'&&!Number.isFinite(value))throw Error('Invalid input');Object.defineProperty(next,def.title,{value,enumerable:true,writable:true,configurable:true});inputValues.value=JSON.stringify(next,null,2);status.textContent='Inputs changed; select Add to Chart to apply.';}catch(e){status.textContent=e.message;}};
    label.append(field);settings.append(label);
   }
   settings.hidden=settings.children.length===1;
  }
  source.addEventListener('change',renderSettings);inputValues.addEventListener('change',renderSettings);
  let colorOverride=false,widthOverride=false;
  const originalStyle=node('button','Use script styling');originalStyle.type='button';
  const color=node('input'),width=node('select');color.type='color';color.setAttribute('aria-label','Indicator line color');
  width.setAttribute('aria-label','Indicator line width');for(const n of [1,2,3,4])width.add(new Option(String(n),String(n)));
  color.oninput=()=>{colorOverride=true;};width.onchange=()=>{widthOverride=true;};originalStyle.onclick=()=>{colorOverride=false;widthOverride=false;status.textContent='Original script styling selected.';};
  name.placeholder='Indicator name';name.maxLength=120;name.setAttribute('aria-label','Indicator name');
  source.rows=14;source.spellcheck=false;source.setAttribute('aria-label','Pine Script source');
  status.setAttribute('role','status');
  const newButton=node('button','Create New'),save=node('button','Save Script'),add=node('button','Add to Chart'),hide=node('button','Hide'),remove=node('button','Delete'),duplicate=node('button','Duplicate');
  for(const b of [newButton,save,add,hide,remove,duplicate])b.type='button';
  list.setAttribute('aria-label','Saved indicators');
  let records=[];
  function display(row){selected=row?.id||null;name.value=row?.name||'';source.value=row?.source||'//@version=6\nindicator("My Indicator", overlay=true)\nplot(ta.ema(close, 20))';inputValues.value=JSON.stringify(row?.input_overrides||{},null,2);colorOverride=!!row?.display_settings?.lineColor;widthOverride=!!row?.display_settings?.lineWidth;color.value=row?.display_settings?.lineColor||'#2962ff';width.value=String(row?.display_settings?.lineWidth||2);list.value=selected||'';renderSettings();}
  function render(){list.replaceChildren(new Option('Choose a saved indicator',''));for(const row of records)list.add(new Option(row.name,row.id));list.value=selected||'';}
  async function task(fn){if(busy||disposed)return;busy=true;settings.disabled=true;for(const el of [list,name,source,inputValues,color,width,newButton,save,add,hide,remove,duplicate,originalStyle])el.disabled=true;try{await fn();}catch(e){if(!disposed)status.textContent=e.message||'Request failed';}finally{busy=false;settings.disabled=false;renderSettings();if(!disposed)for(const el of [list,name,source,inputValues,color,width,newButton,save,add,hide,remove,duplicate,originalStyle])el.disabled=false;}}
  async function refresh(){records=initialRecords??await workspace.load();if(disposed)return;render();if(restoreOnMount&&records.some(x=>x.enabled)){const failures=await workspace.restore(await getCandles());if(!disposed)status.textContent=failures.length?'Some saved indicators could not be restored.':'Saved indicators restored.';}}
  async function persist(activate=false){const active=records.find(x=>x.id===selected)?.enabled===true;const row=await workspace.save({id:selected,name:name.value,source:source.value,display_settings:{...(colorOverride?{lineColor:color.value}:{}),...(widthOverride?{lineWidth:Number(width.value)}:{})},input_overrides:parseInputs(inputValues.value)},{activate,candles:activate||active?await getCandles():undefined});if(disposed)return null;records=[row,...records.filter(x=>x.id!==row.id)];display(row);render();return row;}
  list.onchange=()=>display(records.find(x=>x.id===list.value));
  newButton.onclick=()=>display(null);
  save.onclick=()=>task(async()=>{if(await persist())status.textContent='Private script saved.';});
  add.onclick=()=>task(async()=>{const row=await persist(true);if(!row)return;if(!disposed)status.textContent='Indicator added to your chart.';});
  hide.onclick=()=>task(async()=>{if(selected){await workspace.hide(selected);records=records.map(r=>r.id===selected?{...r,enabled:false}:r);}status.textContent='Indicator hidden.';});
  duplicate.onclick=()=>task(async()=>{if(!selected)throw Error('Choose a saved indicator first.');const row=await workspace.duplicate(selected);if(disposed)return;records=[row,...records];display(row);render();status.textContent='Private script duplicated.';});
  remove.onclick=()=>task(async()=>{if(!selected)return;if(!window.confirm('Delete this private indicator?'))return;await workspace.remove(selected);if(disposed)return;records=records.filter(x=>x.id!==selected);display(null);render();status.textContent='Deleted.';});
  root.replaceChildren(title,privacy,list,newButton,name,source,settings,inputLabel,color,width,originalStyle,save,add,hide,duplicate,remove,status);
  display(null);task(refresh);
  return ()=>{disposed=true;workspace.dispose();root.replaceChildren();};
}
