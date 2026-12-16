// Non-executing parser for common constant Pine inputs. Dynamic expressions remain advanced-only.
function splitArgs(s){
 const out=[];let start=0,depth=0,quote=null,esc=false;
 for(let i=0;i<s.length;i++){
  const c=s[i];if(quote){if(esc)esc=false;else if(c==='\\')esc=true;else if(c===quote)quote=null;continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if('([{'.includes(c))depth++;else if(')]}'.includes(c))depth--;
  else if(c===','&&depth===0){out.push(s.slice(start,i).trim());start=i+1;}
 }
 out.push(s.slice(start).trim());return out;
}
function literal(s){
 if(s==null)return undefined;
 if(s==='true'||s==='false')return s==='true';
 if(/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s))return Number(s);
 if(/^"(?:[^"\\]|\\.)*"$/.test(s)){try{return JSON.parse(s);}catch{return undefined;}}
 if(/^'[^'\\]*'$/.test(s))return s.slice(1,-1);
 if(/^#[\da-f]{6}$/i.test(s))return s;
 const rgb=s.match(/^color\.rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
 if(rgb&&rgb.slice(1).every(x=>Number(x)<=255))return '#'+rgb.slice(1).map(x=>Number(x).toString(16).padStart(2,'0')).join('');
 return undefined;
}
export function describePineInputs(source){
 if(typeof source!=='string'||source.length>262144)return [];
 const result=[],seen=new Set();
 // Only inspect actual assignment statements, never comments or quoted examples.
 const re=/^\s*(?:var\s+)?(?:bool|int|float|string|color)?\s*([A-Za-z_]\w*)\s*=\s*input\.(bool|int|float|string|color|source|timeframe|session)\s*\(/gm;
 for(const m of source.matchAll(re)){
  let i=m.index+m[0].length,depth=1,q=null,esc=false;
  for(;i<source.length&&depth;i++){
   const c=source[i];if(q){if(esc)esc=false;else if(c==='\\')esc=true;else if(c===q)q=null;continue;}
   if(c==='"'||c==="'")q=c;else if(c==='(')depth++;else if(c===')')depth--;else if(c==='/'&&source[i+1]==='/')break;
  }
  if(depth)continue;
  const args=splitArgs(source.slice(m.index+m[0].length,i-1)),named=new Map(),pos=[];
  for(const a of args){const n=a.match(/^([A-Za-z_]\w*)\s*=\s*([\s\S]*)$/);if(n)named.set(n[1],n[2]);else pos.push(a);}
  const title=literal(named.get('title')??pos[1]),type=m[2],raw=named.get('defval')??pos[0],value=type==='source'?raw:literal(raw);
  if(typeof title!=='string'||!title.trim()||title.length>120||seen.has(title)||['__proto__','constructor','prototype'].includes(title))continue;
  if(type==='bool'?typeof value!=='boolean':type==='int'? !Number.isSafeInteger(value):type==='float'?typeof value!=='number'||!Number.isFinite(value):type==='color'?typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value):typeof value!=='string')continue;
  const optionsText=named.get('options');let options;if(type==='source'){options=['open','high','low','close','hl2','hlc3','ohlc4'];if(!options.includes(value))continue;}
  if(optionsText){if(!optionsText.startsWith('[')||!optionsText.endsWith(']'))continue;options=splitArgs(optionsText.slice(1,-1)).map(literal);if(options.some(x=>typeof x!==typeof value)||!options.includes(value))continue;}
  const min=literal(named.get('minval')),max=literal(named.get('maxval')),step=literal(named.get('step'));
  seen.add(title);result.push({title,type,value,options,min,max,step,...(typeof literal(named.get('group'))==='string'?{group:literal(named.get('group'))}:{}),...(typeof literal(named.get('tooltip'))==='string'?{tooltip:literal(named.get('tooltip'))}:{}),...(['timeframe','session'].includes(type)?{variable:m[1]}:{})});if(result.length>=64)break;
 }
 return result;
}
