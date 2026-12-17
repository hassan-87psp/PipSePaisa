import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validateDrawings} from '../advancedcharts/owner-drawing-store.mjs';
import {validatePreferences} from '../advancedcharts/owner-preferences.mjs';
const style={text:'A\nB',fontFamily:'Georgia',bold:true,italic:true,wrap:false,textWidth:200,textSize:24,screenAnchor:[.3,.4],unknown:'discard'};
const r={id:'text-test',kind:'anchored-text',points:[{time:100,price:10},{time:100,price:10}],color:'#123456',style};
test('text settings and screen anchor survive drawing save/load',()=>{const x=validateDrawings([r])[0];for(const k of ['text','fontFamily','bold','italic','wrap','textWidth','textSize','screenAnchor'])assert.deepEqual(x.style[k],style[k]);assert.equal(x.style.unknown,undefined);assert.equal(validateDrawings([{...r,style:{...style,screenAnchor:[2,0]}}])[0].style.screenAnchor,undefined);});
test('text defaults preserve formatting but not screen placement',()=>{const x=validatePreferences({drawingDefaults:{'anchored-text':{color:r.color,style}}}).drawingDefaults['anchored-text'].style;assert.equal(x.fontFamily,'Georgia');assert.equal(x.bold,true);assert.equal(x.textWidth,200);assert.equal(x.screenAnchor,undefined);});
