import test from 'node:test';
import assert from 'node:assert/strict';
import {describePineInputs} from './pine-input-schema.mjs';
test('typed settings parse safe constant declarations without executing source',()=>{
 const code=['//@version=6','// hidden=input.bool(true,"Comment")','show=input.bool(true,"Show zones")','page=input.string("Overview","Page",options=["Overview","Levels"])','tone=input.color(color.rgb(8,153,129),"Candle color")','length=input.int(20,title="Length",minval=1,maxval=200)','dynamic=input.int(foo(),"Dynamic")'].join('\n');
 const defs=describePineInputs(code);
 assert.deepEqual(defs.map(x=>x.title),['Show zones','Page','Candle color','Length']);
 assert.equal(defs[0].value,true);assert.deepEqual(defs[1].options,['Overview','Levels']);assert.equal(defs[2].value,'#089981');assert.equal(defs[3].min,1);assert.equal(defs[3].max,200);
});
test('does not expose unsafe or duplicate input keys',()=>{
 assert.deepEqual(describePineInputs('a=input.bool(true,"__proto__")\nb=input.bool(true,"A")\nc=input.bool(false,"A")').map(x=>x.title),['A']);
});
