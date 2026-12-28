const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const src=fs.readFileSync('course-marketplace-v3.js','utf8');
function fixture(state,paidState='not_enrolled'){
 const window={addEventListener(){}};
 const document={readyState:'loading',addEventListener(){}};
 const box={window,document,console};
 const pos=src.lastIndexOf('})();');
 const expose=`courseData={basic:{key:'basic',type:'free'},fundamental:{key:'fundamental',type:'free'},'advance-fundamental':{key:'advance-fundamental',type:'paid'},advanced:{key:'advanced',type:'paid'},vsa:{key:'vsa',type:'paid'}};enrollmentState.fundamental=${JSON.stringify(state)};enrollmentState['advance-fundamental']=${JSON.stringify(paidState)};window.probe={marketplaceCourses,courseDiscoverable,courseDetailAccessible,courseData,match(filter,key){marketplaceFilter=filter;return marketplaceFilterMatch(courseData[key]);}};`;
 vm.runInNewContext(src.slice(0,pos)+expose+src.slice(pos),box);
 return window.probe;
}
test('retired free Fundamental is excluded from catalog, related courses and direct details for new members',()=>{
 for(const state of ['not_enrolled','pending','rejected','revoked']){
  const p=fixture(state);
  assert.equal(p.marketplaceCourses('all').length,3);
  assert.equal(p.marketplaceCourses('free').some(c=>c.key==='fundamental'),false);
  assert.equal(p.marketplaceCourses('learning').some(c=>c.key==='fundamental'),false);
  assert.equal(p.courseDiscoverable(p.courseData.fundamental),false);
  assert.equal(p.courseDetailAccessible(p.courseData.fundamental),false);
  assert.equal(p.courseDetailAccessible(p.courseData['advance-fundamental']),false);
  assert.equal(p.courseDiscoverable(p.courseData['advance-fundamental']),false);
  assert.equal(p.match('all','basic'),true);
 }
});
test('existing approved Fundamental users retain My Learning and course details only',()=>{
 const p=fixture('approved');
 assert.equal(p.marketplaceCourses('all').length,3);
 assert.equal(p.marketplaceCourses('learning').some(c=>c.key==='fundamental'),true);
 assert.equal(p.match('learning','fundamental'),true);
 assert.equal(p.match('all','fundamental'),false);
 assert.equal(p.match('free','fundamental'),false);
 assert.equal(p.courseDetailAccessible(p.courseData.fundamental),true);
});
test('member dashboard uses cache-busted marketplace script',()=>{
 assert.match(fs.readFileSync('my-courses/index.html','utf8'),/course-marketplace-v3\.js\?v=20261228-both-fundamental-hidden/);
});

test('hidden paid Advance Fundamental preserves approved and existing payment paths only',()=>{
 const p=fixture('not_enrolled','approved');
 const key='advance-fundamental';
 assert.equal(p.marketplaceCourses('all').length,3);
 assert.equal(p.marketplaceCourses('learning').some(c=>c.key===key),true);
 assert.equal(p.courseDetailAccessible(p.courseData[key]),true);
 assert.equal(p.match('paid',key),false);
 for(const state of ['pending','processing','expired','rejected']){
  const x=fixture('not_enrolled',state);
  assert.equal(x.marketplaceCourses('pending').some(c=>c.key===key),true);
  assert.equal(x.match('pending',key),true);
  assert.equal(x.courseDetailAccessible(x.courseData[key]),true);
  assert.equal(x.marketplaceCourses('all').some(c=>c.key===key),false);
 }
});
