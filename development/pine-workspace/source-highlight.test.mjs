import test from 'node:test';
import assert from 'node:assert/strict';
import {pineHighlight} from './source-highlight.mjs';
test('lexical highlighting preserves exact whitespace, strings, comments and script text',()=>{
 const source='//@version=6\nindicator("if \\"quoted\\"")\n  var float x=1.25 // plot(close)\nplot(x)\n';
 const tokens=pineHighlight(source);assert.equal(tokens.map(t=>t.text).join(''),source);
 assert.ok(tokens.some(t=>t.kind==='keyword'&&t.text==='var'));assert.ok(tokens.some(t=>t.kind==='comment'&&t.text==='// plot(close)'));
 assert.ok(tokens.some(t=>t.kind==='string'&&t.text.includes('if')));assert.ok(tokens.some(t=>t.kind==='function'&&t.text==='plot'));
 assert.equal(pineHighlight('a'.repeat(262145)),null);
});
