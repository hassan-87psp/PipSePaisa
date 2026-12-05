// Conservative static discovery, not a full Pine parser. Never execute code in the parent.
// Unsupported dynamic or cross-symbol dependencies must fail closed.
import {describePineInputs} from './pine-input-schema.mjs';
const aliases=Object.freeze({'1':'1','5':'5','15':'15','30':'30','60':'60','240':'240','D':'D','1D':'D','W':'W','1W':'W','M':'M','1M':'M'});
function tokenize(source){
 if(typeof source!=='string'||source.length>262144)throw Error('Invalid Pine source');
 const tokens=[];
 for(let i=0;i<source.length;){
  const c=source[i];
  if(/\s/.test(c)){i++;continue;}
  if(c==='/'&&source[i+1]==='/'){while(i<source.length&&source[i]!=='\n')i++;continue;}
  if(c==='"'||c==="'"){
   const quote=c;let value='',done=false,escaped=false;i++;
   while(i<source.length){const x=source[i++];if(x===quote){done=true;break;}if(x==='\\'){escaped=true;if(i>=source.length)break;value+=source[i++];}else value+=x;}
   if(!done)throw Error('Unterminated Pine string');tokens.push({kind:escaped?'escaped-string':'string',value});continue;
  }
  const m=source.slice(i).match(/^[A-Za-z_][A-Za-z_0-9]*/);
  if(m){tokens.push({kind:'word',value:m[0]});i+=m[0].length;continue;}
  tokens.push({kind:'punct',value:c});i++;
 }
 return tokens;
}
function matches(tokens,values){return tokens.length===values.length&&tokens.every((t,i)=>t.kind!=='string'&&t.kind!=='escaped-string'&&t.value===values[i]);}
function argumentsAt(tokens,start){
 const args=[];let arg=[],stack=[];
 for(let i=start+1;i<tokens.length;i++){
  const t=tokens[i],p=t.kind==='punct'?t.value:'';
  if(p==='('||p==='['||p==='{')stack.push(p);
  if(p===')'||p===']'||p==='}'){
   if(!stack.length){if(p!==')')throw Error('Invalid Pine request arguments');args.push(arg);return args;}
   if(stack.pop()!=={')':'(',']':'[','}':'{'}[p])throw Error('Invalid Pine request arguments');
  }
  if(p===','&&!stack.length){args.push(arg);arg=[];}else arg.push(t);
 }
 throw Error('Unterminated Pine request');
}
export function discoverPineDependencies({source,resolution,inputOverrides={}}){
 const tokens=tokenize(source),resolutions=new Set();
 if(!Object.hasOwn(aliases,resolution))throw Error('Unsupported chart timeframe');
 const declared=new Map(),unsafe=new Set();
 // Only recognize unambiguous literal const strings and literal input.timeframe assignments.
 // No evaluation of user source in the trusted browser.
 function register(name,values){if(declared.has(name))unsafe.add(name);else declared.set(name,values);}
 for(const m of source.matchAll(/^const[ \t]+string[ \t]+([A-Za-z_]\w*)[ \t]*=[ \t]*("(?:[^"\\]|\\.)*"|'[^'\\]*')[ \t]*(?:\/\/[^\n]*)?$/gm)){
  const value=tokenize(m[2]);if(value.length===1&&value[0].kind==='string')register(m[1],[value[0].value]);
 }
 for(const def of describePineInputs(source).filter(d=>d.type==='timeframe')){
  // Duplicate titles are ambiguous; require explicit literal requests instead.
  const value=Object.hasOwn(inputOverrides,def.title)?inputOverrides[def.title]:def.value;
  if(typeof value!=='string'||def.options&&!def.options.includes(value))throw Error('Invalid timeframe input: '+def.title);
  register(def.variable,[value]);
 }
 for(const name of declared.keys()){
  let writes=0;
  for(let j=0;j<tokens.length;j++){if(tokens[j].kind!=='word'||tokens[j].value!==name)continue;
   if(tokens[j+1]?.value==='='&&tokens[j+2]?.value!=='=')writes++;
   if(tokens[j+1]?.value===':'&&tokens[j+2]?.value==='=')unsafe.add(name);
  }
  if(writes!==1)unsafe.add(name);
 }
 function resolve(tf,depth=0){
  if(depth>8)throw Error('Unsupported nested timeframe expression');
  if(matches(tf,['timeframe','.','period']))return [resolution];
  if(tf.length===1&&tf[0].kind==='string')return [tf[0].value||resolution];
  if(tf.length===1&&tf[0].kind==='word'&&declared.has(tf[0].value)&&!unsafe.has(tf[0].value))return declared.get(tf[0].value).map(v=>v||resolution);
  // Conservatively acquire both literal branches of a simple conditional. Runtime
  // still determines the branch; an unavailable branch must not silently substitute.
  let level=0,q=-1,colon=-1;
  for(let k=0;k<tf.length;k++){const x=tf[k];if(x.kind!=='punct')continue;if(['(','[','{'].includes(x.value))level++;else if([')',']','}'].includes(x.value))level--;else if(level===0&&x.value==='?'&&q<0)q=k;else if(level===0&&x.value===':'&&q>=0){colon=k;break;}}
  if(q>0&&colon>q+1&&colon<tf.length-1)return [...new Set([...resolve(tf.slice(q+1,colon),depth+1),...resolve(tf.slice(colon+1),depth+1)])];
  throw Error('Dynamic Pine timeframe requires a supported dependency resolver');
 }
 for(let i=0;i<tokens.length-3;i++){
  if(!matches(tokens.slice(i,i+2),['request','.']))continue;
  const method=tokens[i+2].value;
  if(!matches(tokens.slice(i+3,i+4),['('])||method!=='security')throw Error('Unsupported Pine request dependency: '+method);
  const args=argumentsAt(tokens,i+3);
  const named=new Map(),pos=[];
  for(const arg of args){if(arg[0]?.kind==='word'&&arg[1]?.kind==='punct'&&arg[1].value==='=')named.set(arg[0].value,arg.slice(2));else pos.push(arg);}
  const symbol=named.get('symbol')??pos[0]??[],tf=named.get('timeframe')??pos[1]??[];
  if(!matches(symbol,['syminfo','.','tickerid'])&&!(symbol.length===1&&symbol[0].kind==='string'&&symbol[0].value===''))throw Error('Cross-symbol or dynamic Pine request is not supported');
  for(const value of resolve(tf)){
   if(!Object.hasOwn(aliases,value))throw Error('Unsupported Pine timeframe: '+value);
   resolutions.add(aliases[value]);
  }
 }
 // Conservative lower-bound warm-up for known literal/constant integer lengths only.
 const integerInputs=new Map();
 for(const def of describePineInputs(source).filter(x=>x.type==='int')){
  const value=Object.hasOwn(inputOverrides,def.title)?inputOverrides[def.title]:def.value;
  if(!Number.isSafeInteger(value)||def.min!=null&&value<def.min||def.max!=null&&value>def.max||def.options&&!def.options.includes(value))throw Error('Invalid integer input: '+def.title);
  const writes=tokens.filter((t,i)=>t.kind==='word'&&t.value===def.variable&&(tokens[i+1]?.value==='='&&tokens[i+2]?.value!=='='||tokens[i+1]?.value===':'&&tokens[i+2]?.value==='=')).length;
  if(writes===1)integerInputs.set(def.variable,value);
 }
 const lengthOf=arg=>{if(arg?.length===1&&arg[0].kind==='word')return integerInputs.get(arg[0].value);const v=arg?.map(t=>t.kind==='punct'?t.value:'?').join('');return /^\d+$/.test(v??'')?Number(v):null;};
 let minBars=1;
 for(let i=0;i<tokens.length-3;i++){
  if(!matches(tokens.slice(i,i+2),['ta','.'])||tokens[i+3].value!=='(')continue;
  const method=tokens[i+2].value;if(!['sma','ema','rma','wma','highest','lowest','stdev','atr','rsi'].includes(method))continue;
  const args=argumentsAt(tokens,i+3),named=args.find(a=>a[0]?.value==='length'&&a[1]?.value==='=');
  const len=lengthOf(named?named.slice(2):method==='atr'?args[0]:args.length===1?args[0]:args[1]);
  if(Number.isSafeInteger(len)&&len>0)minBars=Math.max(minBars,len+(method==='rsi'?1:0));
 }
 if(minBars>5000)throw Error('Indicator lookback exceeds supported snapshot quota');
 return {resolutions:[...resolutions].filter(tf=>tf!==aliases[resolution]),minBars};
}
