const test=require('node:test'),assert=require('node:assert/strict');
const {screenYear,digest,replay,YEARS}=require('../research-lab/auto-research.js');
const stat=(net,trades=600)=>({net_r:net,trades,win_rate:72,pf:2.1,max_dd_r:3});
const config=(name,stats)=>({config:name,stats,tf:'M15'});
test('reverse screening never treats missing coverage as loss and eliminates it',()=>{
 const a=config('a',{'2026':stat(5),'2025':stat(3)}),b=config('b',{'2026':stat(-1)}),c=config('c',{'2026':stat(1,0)}),d=config('d',{}),e=config('e',{'2026':stat(8),'2025':stat(-2)});
 let s=screenYear([a,b,c,d,e],'2026',[]);assert.deepEqual(s.retained.map(x=>x.config),['e','a']);assert.deepEqual(s.losing,['b']);assert.deepEqual(s.empty,['c']);assert.deepEqual(s.missing,['d']);
 s=screenYear(s.retained,'2025',['2026']);assert.deepEqual(s.retained.map(x=>x.config),['a']);assert.deepEqual(s.losing,['e']);
});
test('targets require trade count and PF in each year',()=>{const a=config('a',{'2026':stat(5),'2025':stat(3,10)});const d=digest(a,['2026','2025']);assert.equal(d.strictTarget,false);assert.equal(d.netR,8);assert.equal(d.worstR,3)});
test('cost stress recalculates pips and equity from records, with correct cost and streak',()=>{
 const rows=[{entry:1,exit:2,risk:2,gross_r:2},{entry:3,exit:4,risk:2,gross_r:-1},{entry:5,exit:6,risk:2,gross_r:-1}];
 const r=replay(rows,.2);assert.ok(Math.abs(r.netR+.3)<1e-9);assert.ok(Math.abs(r.netPips+6)<1e-9);assert.equal(r.lossStreak,2);assert.equal(r.avgSL,20);assert.ok(Math.abs(r.drawdownPips-44)<1e-9);assert.ok(r.accounts.find(a=>a.initial===1000).profit<0);
 assert.ok(replay(rows,.6).netPips<r.netPips);
});
test('bad rows fail closed',()=>assert.throws(()=>replay([{entry:1,exit:2,risk:0,gross_r:2}],.2)));
test('seven rounds in requested order',()=>assert.deepEqual(YEARS,['2026','2025','2024','2023','2022','2021','2020']));
test('one-click mount completes seven stages; owner access required; exports enabled',async()=>{
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.style={};this.disabled=false;this.textContent=''}
  append(...xs){this.children.push(...xs)}
  replaceChildren(...xs){this.children=xs}
  setAttribute(){}
 }
 global.HTMLElement=Element;global.document={createElement:t=>new Element(t)};
 const {mount}=require('../research-lab/auto-research.js');
 const container=new Element('section'),a=config('a',Object.fromEntries(YEARS.map(y=>[y,stat(1,1)])));
 let granted=true,checks=0,loaded=0;
 mount({container,all:[a],recorded:new Set(['2025/M15','2026/M15']),loadRecords:async()=>{loaded++;return [{entry:1,exit:2,risk:2,gross_r:2}]},assertOwner:async()=>{checks++},isGranted:()=>granted,onSelect:()=>{}});
 const start=container.children[0].children[1],status=container.children[2];
 await start.onclick();
 assert.match(status.textContent,/Completed · 7 rounds · 1 seven-year survivors · 6 cost scenarios/);
 assert.equal(loaded,2);assert.equal(checks,1);assert.equal(container.children[4].children[1].disabled,false);
 granted=false;await start.onclick();assert.equal(loaded,2);
 delete global.HTMLElement;delete global.document;
});
