import test from 'node:test';
import assert from 'node:assert/strict';
import {createPrivatePineStore} from '../development/pine-workspace/private-store.mjs';
const source='//@version=6\nindicator("Test", overlay=true)\nplot(close)';
function fixture(){
 let account='A',requests=0,row={id:'owned',user_id:'A',name:'Original',source,updated_at:'2026-12-01T00:00:00.000Z'};
 const client={auth:{getUser:async()=>({data:{user:{id:account}}})},from(table){
  assert.equal(table,'psp_private_pine_scripts');requests++;
  let op='read',fields,filters=[];
  const query={select(){return query;},eq(k,v){filters.push([k,v]);return query;},order(){return query;},limit(){return query;},update(v){op='update';fields=v;return query;},delete(){op='delete';return query;},
   async maybeSingle(){if(!row||!filters.every(([k,v])=>row[k]===v))return {data:null,error:null};if(op==='delete'){const result={id:row.id};row=null;return {data:result};}if(op==='update')row={...row,...fields};return {data:{...row}};},
   async single(){return query.maybeSingle();},then(resolve,reject){return Promise.resolve({data:row&&filters.every(([k,v])=>row[k]===v)?[{...row}]:[],error:null}).then(resolve,reject);}
  };return query;
 }};
 return {store:createPrivatePineStore(client),switchAccount:v=>account=v,requests:()=>requests,row:()=>row};
}
test('private list rejects changed owner before database access',async()=>{
 const f=fixture();f.switchAccount('B');await assert.rejects(f.store.list('A'),/Account changed/);assert.equal(f.requests(),0);
 f.switchAccount('A');assert.equal((await f.store.list('A'))[0].id,'owned');
});
test('stale cloud edit cannot overwrite a newer private script',async()=>{
 const f=fixture(),revision=f.row().updated_at;
 const draft={id:'owned',name:'First edit',source};
 const fresh=await f.store.save(draft,'A',revision);
 assert.notEqual(fresh.updated_at,revision);
 await assert.rejects(f.store.save({...draft,name:'Stale edit'},'A',revision),/changed in another session/);
 assert.equal(f.row().name,'First edit');
 await assert.rejects(f.store.remove('owned','A',revision),/changed in another session/);
 assert.equal(f.row().id,'owned');
 await f.store.remove('owned','A',fresh.updated_at);assert.equal(f.row(),null);
});
test('revision checks cannot bypass owner identity',async()=>{
 const f=fixture(),revision=f.row().updated_at;f.switchAccount('B');
 await assert.rejects(f.store.save({id:'owned',name:'Other',source},'A',revision),/Account changed/);
 await assert.rejects(f.store.remove('owned','A',revision),/Account changed/);
 assert.equal(f.requests(),0);assert.equal(f.row().name,'Original');
});
