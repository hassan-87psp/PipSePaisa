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
 assert.match(catalog,/disabled aria-disabled="true">Fundamental Enrollment Closed/);
 assert.match(catalog,/pspPublicCourseCTA\('basic-b5'\)/);
});
