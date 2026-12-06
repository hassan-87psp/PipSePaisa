// Not wired into production until licensing, data and security acceptance.
import {pineHighlight} from './source-highlight.mjs';
import {describePineInputs} from './pine-input-schema.mjs';
export function mountPineEditor(root,{workspace,getCandles,restoreOnMount=true,initialRecords=null,storageOnly=false}){
  const parseInputs=text=>{try{return JSON.parse(text||'{}');}catch(e){throw Error('Pine inputs must be valid JSON');}};
  let selected=null,busy=false,disposed=false,baseline=null;
  const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
  const title=node('h2','My Scripts');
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
    field.onchange=()=>{try{const next=parseInputs(inputValues.value);if(!next||typeof next!=='object'||Array.isArray(next))throw Error('Invalid inputs');if(!field.checkValidity())throw Error('Input outside allowed range');const value=def.options?def.options[Number(field.value)]:def.type==='bool'?field.checked:field.type==='number'?field.valueAsNumber:field.value;if(value===undefined||typeof value==='number'&&!Number.isFinite(value))throw Error('Invalid input');Object.defineProperty(next,def.title,{value,enumerable:true,writable:true,configurable:true});inputValues.value=JSON.stringify(next,null,2);status.textContent=storageOnly?'Inputs changed; save the private script.':'Inputs changed; select Add to Chart to apply.';}catch(e){status.textContent=e.message;}};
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
  const validate=node('button','Validate'),newButton=node('button','Create New'),save=node('button','Save Script'),add=node('button','Add to Chart'),hide=node('button','Hide'),remove=node('button','Delete'),duplicate=node('button','Duplicate');
  for(const b of [validate,newButton,save,add,hide,remove,duplicate])b.type='button';
  list.setAttribute('aria-label','Saved indicators');
  let records=[];
  let undoStack=[],redoStack=[],previousText='',highlightFrame=0;
  function resetHistory(){undoStack=[];redoStack=[];previousText=source.value;closeCompletion();}
  function snapshot(){return JSON.stringify([name.value,source.value,inputValues.value,colorOverride?color.value:null,widthOverride?width.value:null]);}
  function dirty(){return baseline!==null&&snapshot()!==baseline;}
  function allowDiscard(){return !dirty()||window.confirm('Discard unsaved private script changes?');}
  function beforeUnload(e){if(dirty()){e.preventDefault();e.returnValue='';}}
  window.addEventListener('beforeunload',beforeUnload);
  function display(row){selected=row?.id||null;name.value=row?.name||'';source.value=row?.source||'//@version=6\nindicator("My Indicator", overlay=true)\nplot(ta.ema(close, 20))';inputValues.value=JSON.stringify(row?.input_overrides||{},null,2);colorOverride=!!row?.display_settings?.lineColor;widthOverride=!!row?.display_settings?.lineWidth;color.value=row?.display_settings?.lineColor||'#2962ff';width.value=String(row?.display_settings?.lineWidth||2);list.value=selected||'';resetHistory();renderSettings();baseline=snapshot();}
  function render(){list.replaceChildren(new Option('Choose a saved indicator',''));for(const row of records)list.add(new Option(row.name,row.id));list.value=selected||'';}
  async function task(fn){if(busy||disposed)return;closeCompletion();busy=true;settings.disabled=true;for(const el of [list,name,source,inputValues,color,width,validate,newButton,save,add,hide,remove,duplicate,originalStyle])el.disabled=true;try{await fn();}catch(e){if(!disposed)status.textContent=e.message||'Request failed';}finally{busy=false;settings.disabled=false;renderSettings();if(!disposed)for(const el of [list,name,source,inputValues,color,width,validate,newButton,save,add,hide,remove,duplicate,originalStyle])el.disabled=false;}}
  async function refresh(){records=initialRecords??await workspace.load();if(disposed)return;render();if(!storageOnly&&restoreOnMount&&records.some(x=>x.enabled)){const failures=await workspace.restore(await getCandles());if(!disposed)status.textContent=failures.length?'Some saved indicators could not be restored.':'Saved indicators restored.';}}
  async function persist(activate=false){const active=!storageOnly&&records.find(x=>x.id===selected)?.enabled===true;const row=await workspace.save({id:selected,name:name.value,source:source.value,display_settings:{...(colorOverride?{lineColor:color.value}:{}),...(widthOverride?{lineWidth:Number(width.value)}:{})},input_overrides:parseInputs(inputValues.value)},{activate,candles:activate||active?await getCandles():undefined});if(disposed)return null;records=[row,...records.filter(x=>x.id!==row.id)];display(row);render();return row;}
  validate.onclick=()=>task(async()=>{await workspace.validateDraft({source:source.value,input_overrides:parseInputs(inputValues.value)},await getCandles());if(!disposed)status.textContent='Validation passed.';});
  list.onchange=()=>{if(!allowDiscard()){list.value=selected||'';return;}display(records.find(x=>x.id===list.value));lines();};
  newButton.onclick=()=>{if(allowDiscard()){display(null);lines();}};
  save.onclick=()=>task(async()=>{if(await persist())status.textContent='Private script saved.';});
  add.onclick=()=>task(async()=>{const row=await persist(true);if(!row)return;if(!disposed)status.textContent='Indicator added to your chart.';});
  hide.onclick=()=>task(async()=>{if(selected){await workspace.hide(selected);records=records.map(r=>r.id===selected?{...r,enabled:false}:r);}status.textContent='Indicator hidden.';});
  duplicate.onclick=()=>task(async()=>{if(!allowDiscard())return;if(!selected)throw Error('Choose a saved indicator first.');const row=await workspace.duplicate(selected);if(disposed)return;records=[row,...records];display(row);render();status.textContent='Private script duplicated.';});
  remove.onclick=()=>task(async()=>{if(!selected||!allowDiscard())return;if(!window.confirm('Delete this private indicator?'))return;await workspace.remove(selected);if(disposed)return;records=records.filter(x=>x.id!==selected);display(null);render();status.textContent='Deleted.';});
  root.classList.add('psp-pine-editor');
  const style=node('style');style.textContent='.psp-pine-editor{background:#fff;color:#131722;border-top:1px solid #e0e3eb;font:13px system-ui,sans-serif;padding:10px;box-sizing:border-box;min-width:0}.psp-pine-editor button,.psp-pine-editor input,.psp-pine-editor select,.psp-pine-editor textarea{font:inherit;box-sizing:border-box;max-width:100%;color:inherit}.psp-pine-editor button{background:#fff;border:1px solid #d1d4dc;border-radius:5px;padding:7px 10px;cursor:pointer}.psp-pine-editor button:disabled{opacity:.5;cursor:default}.psp-pine-editor .pine-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px}.psp-pine-editor .pine-source{display:grid;grid-template-columns:3.5em minmax(0,1fr);border:1px solid #d1d4dc;border-radius:4px;overflow:hidden;height:260px;resize:vertical;min-height:140px;max-height:70vh}.psp-pine-editor .pine-source pre,.psp-pine-editor .pine-source textarea{font:13px/20px monospace;margin:0;padding:8px;white-space:pre;overflow:auto;tab-size:4;border:0;resize:none;outline:none}.psp-pine-editor .pine-source pre{background:#f0f3fa;text-align:right;color:#787b86;overflow:hidden;user-select:none}.psp-pine-editor .pine-source textarea{width:100%;height:100%;background:#fff}.psp-pine-editor fieldset{display:flex;flex-wrap:wrap;gap:10px;border:1px solid #e0e3eb;margin:10px 0}.psp-pine-editor fieldset[hidden]{display:none}.psp-pine-editor fieldset label{display:flex;align-items:center;gap:5px}.psp-pine-editor h2{font-size:14px;margin:0}.psp-pine-editor [hidden]{display:none!important}.psp-pine-editor .pine-primary{background:#2962ff;color:#fff;border-color:#2962ff}.psp-pine-editor [role=status]{margin:8px 0;overflow-wrap:anywhere}.psp-pine-editor .pine-manager{max-width:100%;min-width:0}@media(max-width:600px){.psp-pine-editor{padding:6px}.psp-pine-editor .pine-source{height:220px;grid-template-columns:2.8em minmax(0,1fr)}.psp-pine-editor .pine-row>*{max-width:100%}.psp-pine-editor fieldset{display:grid;grid-template-columns:minmax(0,1fr)}}';
  const row=(...items)=>{const el=node('div');el.className='pine-row';el.append(...items);return el;};
  const editorToggle=node('button','Pine Editor'),indicatorToggle=node('button','Indicators'),expand=node('button','Expand'),panel=node('section'),manager=node('div');
  for(const el of [editorToggle,indicatorToggle,expand])el.type='button';
  editorToggle.setAttribute('aria-expanded','true');indicatorToggle.setAttribute('aria-expanded','true');
  editorToggle.onclick=()=>{panel.hidden=!panel.hidden;editorToggle.setAttribute('aria-expanded',String(!panel.hidden));};
  indicatorToggle.onclick=()=>{manager.hidden=!manager.hidden;indicatorToggle.setAttribute('aria-expanded',String(!manager.hidden));};
  const sourceWrap=node('div'),gutter=node('pre'),stack=node('div'),highlight=node('pre');sourceWrap.className='pine-source';gutter.setAttribute('aria-hidden','true');source.wrap='off';stack.className='pine-input-stack';highlight.className='pine-highlight';highlight.setAttribute('aria-hidden','true');stack.append(highlight,source);sourceWrap.append(gutter,stack);
  style.textContent+='.psp-pine-editor .pine-input-stack{position:relative;min-width:0;min-height:0;overflow:hidden}.psp-pine-editor .pine-input-stack pre,.psp-pine-editor .pine-input-stack textarea{position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;text-align:left;background:transparent;letter-spacing:0;white-space:pre;overflow:auto;tab-size:4;font:13px/20px monospace;padding:8px;scrollbar-gutter:stable}.psp-pine-editor .pine-input-stack .pine-highlight{color:#131722;pointer-events:none;user-select:none}.psp-pine-editor .pine-input-stack.highlighted textarea{color:transparent;caret-color:#131722}.psp-pine-editor .pine-input-stack.highlighted textarea::selection{background:#2962ff33;color:transparent}.pine-token-keyword{color:#8250df}.pine-token-string{color:#116329}.pine-token-comment{color:#6e7781}.pine-token-number{color:#0550ae}.pine-token-function{color:#953800}';
  function syncScroll(){gutter.scrollTop=source.scrollTop;highlight.scrollTop=source.scrollTop;highlight.scrollLeft=source.scrollLeft;}
  function paint(){highlightFrame=0;if(disposed)return;const tokens=pineHighlight(source.value);stack.classList.toggle('highlighted',!!tokens);highlight.replaceChildren();if(!tokens)return;const fragment=document.createDocumentFragment();for(const token of tokens){if(token.kind==='plain')fragment.append(document.createTextNode(token.text));else{const span=node('span');span.className='pine-token-'+token.kind;span.textContent=token.text;fragment.append(span);}}fragment.append(document.createTextNode('\n'));highlight.append(fragment);syncScroll();}
  function requestPaint(){if(!highlightFrame)highlightFrame=requestAnimationFrame(paint);}
  function remember(){if(source.value!==previousText){undoStack.push(previousText);if(undoStack.length>8)undoStack.shift();redoStack=[];previousText=source.value;}}
  function history(from,to){if(busy||!from.length)return;to.push(source.value);if(to.length>8)to.shift();source.value=from.pop();previousText=source.value;lines();renderSettings();source.focus();}
  const completionWords=Object.freeze(['indicator','strategy','plot','plotshape','plotchar','barcolor','bgcolor','fill','hline','input.int','input.float','input.bool','input.string','input.color','input.source','ta.sma','ta.ema','ta.rsi','ta.atr','ta.highest','ta.lowest','ta.crossover','ta.crossunder','ta.macd','math.abs','math.max','math.min','request.security','line.new','box.new','label.new','table.new','open','high','low','close','volume','bar_index','syminfo.tickerid','timeframe.period']);
  const suggest=node('button','Complete code'),suggestions=node('select'),insertSuggestion=node('button','Insert');suggest.type=insertSuggestion.type='button';suggestions.setAttribute('aria-label','Pine code suggestions');suggestions.hidden=insertSuggestion.hidden=true;
  let completion=null;
  function closeCompletion(){completion=null;suggestions.hidden=insertSuggestion.hidden=true;}
  function openCompletion(){
   if(busy||disposed)return;const a=source.selectionStart,b=source.selectionEnd;if(a!==b){closeCompletion();return;}
   const prefix=source.value.slice(Math.max(0,a-80),a).match(/[A-Za-z_][A-Za-z0-9_.]*$/)?.[0]||'';
   const choices=completionWords.filter(w=>w.startsWith(prefix)&&w!==prefix).slice(0,20);
   if(!choices.length){closeCompletion();status.textContent='No matching code suggestions.';return;}
   completion={a,b,prefix,text:source.value};suggestions.replaceChildren(...choices.map(w=>new Option(w,w)));suggestions.hidden=insertSuggestion.hidden=false;suggestions.focus();
  }
  function acceptCompletion(){const c=completion,word=suggestions.value;if(busy||disposed||!c||c.text!==source.value||!completionWords.includes(word)||!word.startsWith(c.prefix)){closeCompletion();return;}
   source.setRangeText(word,c.a-c.prefix.length,c.b,'end');closeCompletion();remember();lines();renderSettings();source.focus();}
  suggest.onclick=openCompletion;insertSuggestion.onclick=acceptCompletion;
  suggestions.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();acceptCompletion();}else if(e.key==='Escape'){e.preventDefault();closeCompletion();source.focus();}};
  const undo=node('button','Undo edit'),redo=node('button','Redo edit');undo.type=redo.type='button';undo.onclick=()=>history(undoStack,redoStack);redo.onclick=()=>history(redoStack,undoStack);
  source.addEventListener('keydown',ev=>{
   if((ev.ctrlKey||ev.metaKey)&&ev.code==='Space'){ev.preventDefault();openCompletion();return;}
   if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='s'){ev.preventDefault();save.click();return;}
   if(ev.key==='Escape'){closeCompletion();}
   if((ev.ctrlKey||ev.metaKey)&&['z','y'].includes(ev.key.toLowerCase())){ev.preventDefault();if(ev.key.toLowerCase()==='y'||ev.shiftKey)redo.click();else undo.click();return;}
   if(ev.ctrlKey||ev.metaKey||ev.altKey||ev.isComposing)return;
   const a=source.selectionStart,b=source.selectionEnd,insert=(text,caret)=>{source.setRangeText(text,a,b,'end');source.setSelectionRange(caret,caret);remember();lines();};
   if(ev.key==='Tab'){ev.preventDefault();insert('    ',a+4);}
   if(ev.key==='Enter'){ev.preventDefault();const previous=source.value.slice(source.value.lastIndexOf('\n',a-1)+1,a),indent=previous.match(/^\s*/)?.[0]||'';insert('\n'+indent,a+1+indent.length);}
   const pair={'(':')','[':']','{':'}','"':'"',"'":"'"}[ev.key];
   if(pair){ev.preventDefault();const selectedText=source.value.slice(a,b);source.setRangeText(ev.key+selectedText+pair,a,b,'end');source.setSelectionRange(a+1,a+1+selectedText.length);remember();lines();}
  });
  function lines(){const n=source.value.split('\n').length;gutter.textContent=Array.from({length:n},(_,i)=>i+1).join('\n');syncScroll();requestPaint();}
  source.addEventListener('input',()=>{closeCompletion();remember();lines();});source.addEventListener('scroll',syncScroll);
  const search=node('input'),find=node('button','Find next'),replaceText=node('input'),replaceOne=node('button','Replace');replaceText.placeholder='Replace with';replaceText.setAttribute('aria-label','Replacement text');replaceOne.type='button';replaceOne.onclick=()=>{const q=search.value;if(!q)return;if(source.value.slice(source.selectionStart,source.selectionEnd)!==q){find.click();return;}source.setRangeText(replaceText.value,source.selectionStart,source.selectionEnd,'end');remember();lines();renderSettings();find.click();};search.placeholder='Find in source';search.setAttribute('aria-label','Find in Pine source');find.type='button';
  find.onclick=()=>{const q=search.value;if(!q)return;let index=source.value.indexOf(q,source.selectionEnd);if(index<0)index=source.value.indexOf(q);if(index<0){status.textContent='No match.';return;}source.focus();source.setSelectionRange(index,index+q.length);source.scrollTop=Math.max(0,(source.value.slice(0,index).split('\n').length-2)*20);};
  search.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();find.click();}};
  expand.onclick=()=>{const expanded=sourceWrap.style.height==='60vh';sourceWrap.style.height=expanded?'':'60vh';expand.textContent=expanded?'Expand':'Collapse';};
  const advanced=node('details'),summary=node('summary','Advanced settings');advanced.append(summary,inputLabel,row(color,width,originalStyle));
  const removeFromChart=node('button','Remove from Chart');removeFromChart.type='button';removeFromChart.onclick=()=>hide.click();
  const show=node('button','Show');show.type='button';show.onclick=()=>add.click();
  add.classList.add('pine-primary');manager.className='pine-manager';manager.append(row(title,list,newButton,duplicate,...(storageOnly?[]:[show,hide,removeFromChart]),remove));
  const saveAs=node('button','Save As');saveAs.type='button';saveAs.onclick=()=>task(async()=>{const draftName=window.prompt('Name for new private script',name.value?name.value+' (copy)':'New indicator');if(!draftName?.trim())return;const previous=selected;selected=null;const oldName=name.value;name.value=draftName.slice(0,120);try{if(await persist())status.textContent='New private script saved.';}catch(e){selected=previous;name.value=oldName;throw e;}});
  const checkStructure=node('button','Check structure');checkStructure.type='button';checkStructure.onclick=()=>{const tokens=pineHighlight(source.value);if(!tokens){status.textContent='Source exceeds lexical check limits.';return;}const stack=[],matching={')':'(',']':'[','}':'{'};let invalid=false;for(const token of tokens){if(['string','comment'].includes(token.kind))continue;for(const c of token.text){if('([{'.includes(c))stack.push(c);if(')]}'.includes(c)&&stack.pop()!==matching[c])invalid=true;}}status.textContent=invalid||stack.length?'Unbalanced brackets. Review the source.':/^\s*\/\/@version=[56]\b/m.test(source.value)?'Basic structure check passed. This is not Pine compilation or execution validation.':'Missing supported Pine version directive (5 or 6).';};
  const addDisabled=node('button','Add to Chart');addDisabled.type='button';addDisabled.disabled=true;addDisabled.title='Pine execution requires runtime isolation, licensing and compatibility acceptance';addDisabled.setAttribute('aria-describedby','pine-execution-notice');
  panel.append(row(name,save,saveAs,checkStructure,...(storageOnly?[addDisabled]:[validate,add])),row(search,find,replaceText,replaceOne,undo,redo,expand),row(suggest,suggestions,insertSuggestion),sourceWrap,settings,advanced);
  style.textContent+='body[data-theme=dark] .psp-pine-editor{background:#131722;color:#d1d4dc;border-color:#2a2e39}body[data-theme=dark] .psp-pine-editor button,body[data-theme=dark] .psp-pine-editor input,body[data-theme=dark] .psp-pine-editor select{background:#1e222d;color:#d1d4dc;border-color:#353a47}body[data-theme=dark] .psp-pine-editor .pine-source pre{background:#1e222d;color:#9296a3}body[data-theme=dark] .psp-pine-editor .pine-input-stack .pine-highlight{background:#131722;color:#d1d4dc}body[data-theme=dark] .psp-pine-editor .pine-input-stack.highlighted textarea{caret-color:#fff}body[data-theme=dark] .pine-token-keyword{color:#c4a7ff}body[data-theme=dark] .pine-token-string{color:#8fdaae}body[data-theme=dark] .pine-token-number{color:#8fbfff}body[data-theme=dark] .pine-token-function{color:#f8b86c}body[data-theme=dark] .pine-token-comment{color:#9296a3}.psp-pine-editor .pine-row{gap:6px;margin-bottom:6px}.psp-pine-editor .pine-row input,.psp-pine-editor .pine-row select{padding:6px;border:1px solid #d1d4dc;border-radius:4px}.psp-pine-editor .pine-source{height:clamp(140px,40vh,400px)}';
  const notice=node('p','Private scripts · execution disabled · structure check is lexical only.');notice.hidden=!storageOnly;notice.id='pine-execution-notice';
  root.replaceChildren(style,...(storageOnly?[]:[row(editorToggle,indicatorToggle)]),manager,panel,notice,status);
  const observer=new MutationObserver(lines);observer.observe(list,{childList:true});list.addEventListener('change',lines);newButton.addEventListener('click',lines);
  display(null);lines();task(refresh);
  return ()=>{disposed=true;window.removeEventListener('beforeunload',beforeUnload);if(highlightFrame)cancelAnimationFrame(highlightFrame);observer.disconnect();workspace.dispose();root.replaceChildren();root.classList.remove('psp-pine-editor');};
}
