// Bounded scalar overrides keyed by Pine input titles; never rewrite saved source.
export function validateInputOverrides(value={}){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Inputs must be a JSON object');
 const entries=Object.entries(value);
 if(entries.length>250)throw Error('Maximum 250 input overrides');
 const result=Object.create(null);
 for(const [key,v] of entries){
  if(!key.trim()||key.length>250||['__proto__','constructor','prototype'].includes(key))throw Error('Invalid Pine input title');
  if(!(typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e15||typeof v==='string'&&v.length<=8192))throw Error('Input values must be bounded numbers, booleans or strings');
  result[key]=v;
 }
 if(new TextEncoder().encode(JSON.stringify(result)).length>16000)throw Error('Input settings exceed 16 KB');
 return result;
}
