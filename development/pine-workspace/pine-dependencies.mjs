// Conservative static discovery, not a full Pine parser. Never execute code in the parent.
// Unsupported dynamic or cross-symbol dependencies must fail closed.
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
export function discoverPineDependencies({source,resolution}){
 const tokens=tokenize(source),resolutions=new Set();
 if(!Object.hasOwn(aliases,resolution))throw Error('Unsupported chart timeframe');
 for(let i=0;i<tokens.length-3;i++){
  if(!matches(tokens.slice(i,i+2),['request','.']))continue;
  const method=tokens[i+2].value;
  if(!matches(tokens.slice(i+3,i+4),['('])||method!=='security')throw Error('Unsupported Pine request dependency: '+method);
  const args=argumentsAt(tokens,i+3);
  const named=new Map(),pos=[];
  for(const arg of args){if(arg[0]?.kind==='word'&&arg[1]?.kind==='punct'&&arg[1].value==='=')named.set(arg[0].value,arg.slice(2));else pos.push(arg);}
  const symbol=named.get('symbol')??pos[0]??[],tf=named.get('timeframe')??pos[1]??[];
  if(!matches(symbol,['syminfo','.','tickerid'])&&!(symbol.length===1&&symbol[0].kind==='string'&&symbol[0].value===''))throw Error('Cross-symbol or dynamic Pine request is not supported');
  let value;
  if(matches(tf,['timeframe','.','period']))value=resolution;
  else if(tf.length===1&&tf[0].kind==='string')value=tf[0].value||resolution;
  else throw Error('Dynamic Pine timeframe requires a supported dependency resolver');
  if(!Object.hasOwn(aliases,value))throw Error('Unsupported Pine timeframe: '+value);
  resolutions.add(aliases[value]);
 }
 return {resolutions:[...resolutions].filter(tf=>tf!==aliases[resolution]),minBars:1};
}
