const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('Ad Link SQL maps to Basic B4 and Fundamental B3',()=>{
 const sql=read('supabase/sql/513_current_ad_link_batches.sql');
 for(const s of ['basic_b4','fundamental_b3','Basic Forex Course — Batch 4','Fundamental Forex Course — Batch 3']) assert.ok(sql.includes(s),s);
});
test('Edge Function confirmation and submission use current cohorts',()=>{
 const s=read('supabase/functions/ad-enroll/index.ts');
 for(const x of ['course_batch_key: course === "technical" ? "basic_b4" : "fundamental_b3"','Sir Sajid’s Batch 4','Sir Malik Ghulam Abbas’s Batch 3']) assert.ok(s.includes(x),x);
 assert.ok(!s.includes('Sir Sajid’s Batch 3'));
 assert.ok(!s.includes('Sir Malik Ghulam Abbas’s Batch 2'));
});
test('Sajid landing page displays Batch 5; other landing and compatibility widgets stay unchanged',()=>{
 const sajid=read('sajid-khan-ghori/index.html');
 assert.match(sajid,/5 Live Sessions · Batch 5/);
 assert.match(sajid,/Sir Sajid's Batch 5 \(Client ID/);
 assert.doesNotMatch(sajid,/5 Live Sessions · Batch 4/);
 assert.match(read('ghulam-abbas/index.html'),/Free Course Enrollment · Batch 3/);
 for(const file of ['ad-enroll-v259.js','ad-enroll-v260.js','ad-enroll-v261.js']){
  const src=read(file);assert.match(src,/Batch 4/);assert.match(src,/Batch 3/);
 }
});

test('Closed Fundamental course does not offer a live form and Ad API guards before account creation',()=>{
 const landing=read('ghulam-abbas/index.html');
 assert.match(landing,/Fundamental Enrollment Closed/);
 assert.doesNotMatch(landing,/<form[^>]+id="adForm"/);
 const edge=read('supabase/functions/ad-enroll/index.ts');
 assert.ok(edge.indexOf('availability.data?.enrollment_open !== true')>=0);
 assert.ok(edge.indexOf('availability.data?.enrollment_open !== true')<edge.indexOf('admin.auth.admin.createUser('));
 const catalog=read('courses/index.html');
 assert.doesNotMatch(catalog,/FUNDAMENTAL FOUNDATION|free-fundamental-analysis\//);
 assert.doesNotMatch(catalog,/pspPublicCourseCTA\('advance-fundamental'\)|advanced-fundamental-analysis\//);
 assert.match(read('courses/advanced-fundamental-analysis/index.html'),/name="robots" content="noindex,follow"/);
 const retired=read('courses/free-fundamental-analysis/index.html');
 assert.match(retired,/name="robots" content="noindex,follow"/);
 assert.doesNotMatch(retired,/psp_enroll=|<form\b/);
 assert.match(retired,/href="\/my-courses\/"/);
 for(const path of ['sitemap.xml','mentors/ghulam-abbas/index.html','courses/free-forex-trading-course/index.html','courses/advanced-fundamental-analysis/index.html','courses/advanced-forex-trading-course/index.html']){
  assert.doesNotMatch(read(path),/\/courses\/free-fundamental-analysis\//);
 }
 assert.match(catalog,/pspPublicCourseCTA\('basic-b5'\)/);
});
