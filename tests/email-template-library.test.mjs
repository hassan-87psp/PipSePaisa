import test from 'node:test';import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
const src=stripTypeScriptTypes(await import('node:fs/promises').then(fs=>fs.readFile(new URL('../supabase/functions/send-campaign-email/index.ts',import.meta.url),'utf8')),{mode:'transform'});
const lower=v=>String(v??'').trim().toLowerCase(),validEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const profiles=[{id:'a',email:'a@example.test',full_name:'A'},{id:'b',email:'b@example.test',full_name:'B'},{id:'c',email:'B@example.test',full_name:'C'},{id:'d',email:'d@example.test',full_name:'D'}];
let failUnsub=false;
async function fetchPaged(table){if(table==='profiles')return profiles;if(table==='email_unsubscribes'){if(failUnsub)throw Error('unavailable');return [{email:'d@example.test'}]}return []}
const setup=new Function('fetchPaged','lower','validEmail','esc', src.slice(src.indexOf('function enrollmentSegment'),src.indexOf('function trackingUrls'))+src.slice(src.indexOf('function renderSaved'),src.indexOf('async function sendOne'))+'return {resolveRecipients,renderSaved,renderText}');const {resolveRecipients,renderSaved}=setup(fetchPaged,lower,validEmail,esc);
test('all deduplicates and excludes unsubscribers',async()=>assert.deepEqual((await resolveRecipients('all')).map(x=>x.id),['a','b']));
test('custom only uses selected ids',async()=>assert.deepEqual((await resolveRecipients('custom',null,null,['b','d'])).map(x=>x.id),['b']));
test('empty selection sends to nobody',async()=>assert.equal((await resolveRecipients('custom',null,null,[])).length,0));
test('single select matches exactly one',async()=>assert.deepEqual((await resolveRecipients('single','a')).map(x=>x.id),['a']));
test('unknown audience fails closed',async()=>assert.rejects(()=>resolveRecipients('typo')));
test('unsubscribe lookup failure fails closed',async()=>{failUnsub=true;await assert.rejects(()=>resolveRecipients('all'));failUnsub=false});
test('render substitutes tracked links and escapes personalization',()=>{const rendered=renderSaved('<body><a href="{{cta_url}}">{{first_name}}</a><a href="{{unsubscribe_url}}">Unsubscribe</a></body>','<X> Trader',{cta:'https://a.test',unsubscribe:'https://b.test',pixel:'https://c.test'});assert.match(rendered,/&lt;X&gt;/);assert.match(rendered,/https:\/\/c.test/);assert.doesNotMatch(rendered,/{{/);});
