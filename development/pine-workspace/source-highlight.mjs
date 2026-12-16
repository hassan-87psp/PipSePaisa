// Pure lexical presentation only. Never compiles or executes customer source.
const keywords=new Set(['indicator','strategy','library','import','export','type','enum','method','if','else','for','to','by','in','while','switch','break','continue','var','varip','const','simple','series','and','or','not','int','float','bool','string','color','true','false','na','return']);
export function pineHighlight(source,limit=12000){
 if(typeof source!=='string'||source.length>262144)return null;
 const tokens=[];let i=0,plain=0;
 const emit=(kind,end)=>{if(plain<i)tokens.push({kind:'plain',text:source.slice(plain,i)});tokens.push({kind,text:source.slice(i,end)});i=end;plain=end;};
 while(i<source.length){
  if(tokens.length>limit)return null;
  const c=source[i];
  if(c==='/'&&source[i+1]==='/'){const end=source.indexOf('\n',i);emit('comment',end<0?source.length:end);continue;}
  if(c==='"'||c==="'"){let end=i+1;while(end<source.length){const x=source[end++];if(x==='\\'){end=Math.min(source.length,end+1);continue;}if(x===c||x==='\n')break;}emit('string',end);continue;}
  if(c==='#'&&/^#[0-9a-fA-F]{6}/.test(source.slice(i,i+7))){emit('number',i+(/^#[0-9a-fA-F]{8}/.test(source.slice(i,i+9))?9:7));continue;}
  if(/[A-Za-z_]/.test(c)){let end=i+1;while(end<source.length&&/[A-Za-z0-9_]/.test(source[end]))end++;const word=source.slice(i,end);if(keywords.has(word))emit('keyword',end);else if(source[end]==='(')emit('function',end);else i=end;continue;}
  if(/[0-9]/.test(c)){let end=i+1;while(end<source.length&&/[0-9.]/.test(source[end]))end++;emit('number',end);continue;}
  i++;
 }
 if(plain<source.length)tokens.push({kind:'plain',text:source.slice(plain)});
 return tokens;
}
// Pine strings and comments never span lines, so any line range can be highlighted independently of file size.
export function highlightLines(lines,from,to){const text=lines.slice(from,to).join('\n');return pineHighlight(text,60000);}
// Indentation for the line that follows `line`, matching Pine's four-space block rule.
export function nextIndent(line){const indent=/^\s*/.exec(line)[0],code=line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g,'""').replace(/\/\/.*$/,'').trimEnd();return /=>$/.test(code)||/^\s*(?:if|else|for|while|switch|type|enum)\b/.test(code)||/(?::=|=)\s*(?:if|for|while|switch)\b/.test(code)?indent+'    ':indent;}
