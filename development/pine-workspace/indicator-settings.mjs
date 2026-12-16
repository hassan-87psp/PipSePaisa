// Renders the typed input schema reported by the Pine compiler. Presentation only: it never evaluates source.
export const inputKey=def=>def.key??def.title;
export const inputDefault=def=>def.def!==undefined?def.def:def.value;
const SOURCES=['open','high','low','close','hl2','hlc3','ohlc4','hlcc4'];
export function renderInputSettings(container,defs,overrides,{disabled=false,onChange,onError}){
 const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};let group=null,inline=null,inlineRow=null,target=container;
 for(const def of defs){
  const key=inputKey(def),name=def.title||key,current=Object.hasOwn(overrides,key)?overrides[key]:inputDefault(def);
  if((def.group||'')!==(group??'')){group=def.group||'';inline=inlineRow=null;let section=[...container.children].find(x=>x.dataset.inputSection===group);if(!section){section=node('section');section.dataset.inputSection=group;if(group){const heading=node('strong',group);heading.dataset.inputGroup=group;heading.className='pine-input-group';section.append(heading);}container.append(section);}target=section;}
  const options=def.type==='source'&&!def.options?(SOURCES.includes(inputDefault(def))?SOURCES:['custom',...SOURCES]):def.options,label=node('label',name),field=options?node('select'):node(def.type==='text_area'?'textarea':'input');field.setAttribute('aria-label',name);field.dataset.pineInput='true';field.dataset.inputKey=key;if(def.tooltip){label.title=def.tooltip;const info=node('span','ⓘ');info.className='pine-input-help';info.title=def.tooltip;info.setAttribute('role','img');info.setAttribute('aria-label',def.tooltip);label.append(info);}
  let alpha='';if(options){for(const [i,v] of options.entries())field.add(new Option(String(v),String(i)));field.value=String(options.indexOf(current));}
  else if(def.type==='bool'){field.type='checkbox';field.checked=current===true;}
  else if(def.type==='text_area'){field.value=String(current);field.rows=3;}
  else if(def.type==='time'){field.type='datetime-local';field.value=Number.isFinite(current)?new Date(current).toISOString().slice(0,16):'';}
  else{field.type=def.type==='color'?'color':['int','float','price'].includes(def.type)?'number':'text';field.value=def.type==='color'?String(current).slice(0,7):String(current);if(def.type==='color')alpha=String(current).slice(7);if(Number.isFinite(def.min))field.min=String(def.min);if(Number.isFinite(def.max))field.max=String(def.max);if(field.type==='number')field.step=String(def.step??(def.type==='int'?1:'any'));}
  field.disabled=disabled;
  const commit=()=>{try{if(!field.checkValidity())throw Error('Input outside allowed range');const value=options?options[Number(field.value)]:def.type==='bool'?field.checked:field.type==='number'?field.valueAsNumber:def.type==='time'?Date.parse(field.value+'Z'):def.type==='color'?field.value+alpha:field.value;if(value===undefined||typeof value==='number'&&!Number.isFinite(value))throw Error('Invalid input');onChange(key,value,def);}catch(e){onError(e.message);}};field.onchange=commit;
  if(def.type==='color'){const opacity=node('input');opacity.type='range';opacity.min='0';opacity.max='100';opacity.value=String(alpha?Math.round(parseInt(alpha,16)/2.55):100);opacity.title='Opacity';opacity.setAttribute('aria-label',name+' opacity');opacity.disabled=disabled;opacity.onchange=()=>{const a=Math.round(Number(opacity.value)*2.55);alpha=a>=255?'':a.toString(16).padStart(2,'0');commit();};const pair=node('span');pair.className='pine-color-pair';pair.append(field,opacity);label.append(pair);}else label.append(field);
  if(def.group)label.dataset.inputGroup=def.group;
  if(def.inline){if(inline!==def.inline||!inlineRow){inline=def.inline;inlineRow=node('div');inlineRow.className='pine-input-inline';target.append(inlineRow);}inlineRow.append(label);}else{inline=inlineRow=null;target.append(label);}
 }
 return defs.length;
}
