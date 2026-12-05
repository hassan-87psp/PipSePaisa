// Pure lexical presentation only. Never compiles or executes customer source.
const keywords=new Set(['indicator','strategy','library','import','export','type','method','if','else','for','while','switch','break','continue','var','varip','const','simple','series','int','float','bool','string','color','true','false','na','return']);
export function pineHighlight(source){
 if(typeof source!=='string'||source.length>262144)return null;
 const tokens=[];let i=0,plain=0;
 const emit=(kind,end)=>{if(plain<i)tokens.push({kind:'plain',text:source.slice(plain,i)});tokens.push({kind,text:source.slice(i,end)});i=end;plain=end;};
 while(i<source.length){
  if(tokens.length>12000)return null;
  const c=source[i];
  if(c==='/'&&source[i+1]==='/'){const end=source.indexOf('\n',i);emit('comment',end<0?source.length:end);continue;}
  if(c==='"'||c==="'"){let end=i+1;while(end<source.length){const x=source[end++];if(x==='\\'){end=Math.min(source.length,end+1);continue;}if(x===c||x==='\n')break;}emit('string',end);continue;}
  if(/[A-Za-z_]/.test(c)){let end=i+1;while(end<source.length&&/[A-Za-z0-9_]/.test(source[end]))end++;const word=source.slice(i,end);if(keywords.has(word))emit('keyword',end);else if(source[end]==='(')emit('function',end);else i=end;continue;}
  if(/[0-9]/.test(c)){let end=i+1;while(end<source.length&&/[0-9.]/.test(source[end]))end++;emit('number',end);continue;}
  i++;
 }
 if(plain<source.length)tokens.push({kind:'plain',text:source.slice(plain)});
 return tokens;
}
