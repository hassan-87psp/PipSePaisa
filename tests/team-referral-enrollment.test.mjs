import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function storage() {
  const values = new Map();
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

const flowSource = fs.readFileSync('course-auth-path-v207.js', 'utf8');
const context = {
  window: {},
  location: { pathname: '/courses/', search: '' },
  localStorage: storage(),
  sessionStorage: storage(),
  URLSearchParams
};
vm.runInNewContext(flowSource, context, { timeout: 1000 });
const flow = context.window.PSPCourseAuthFlow;
assert.ok(flow, 'Course auth flow must be available');

const freeAliases = new Map([
  ['basic', 'basic-b5'],
  ['basic-b2', 'basic-b5'],
  ['basic-b3', 'basic-b5'],
  ['basic-b4', 'basic-b5'],
  ['basic-b5', 'basic-b5'],
  ['fundamental', 'fundamental-b3'],
  ['fundamental-b2', 'fundamental-b3'],
  ['fundamental-b3', 'fundamental-b3']
]);
for (const [incoming, expected] of freeAliases) {
  assert.equal(flow.cleanKey(incoming), expected, incoming + ' should resolve to ' + expected);
}

context.window.PSPTrack = {
  getAttribution() { return { slug: 'samiyafx' }; },
  restoreAttribution() {}
};
context.location.search = '?psp_course=basic-b4&psp_auth=signup&ref=samiyafx';
const courseResume = new URL(flow.afterAuth(), 'https://pipsepaisa.com');
assert.equal(courseResume.pathname, '/my-courses/');
assert.equal(courseResume.searchParams.get('psp_enroll'), 'basic-b5');
assert.equal(courseResume.searchParams.get('psp_course_from_auth'), '1');
assert.equal(new URL(flow.authUrl('basic-b2', 'signup'), 'https://pipsepaisa.com')
  .searchParams.get('ref'), 'samiyafx', 'Manager referral must survive auth redirect');

const courses = fs.readFileSync('courses/index.html', 'utf8');
const match = courses.match(/<script id="pspV207TrackedCourseAutoOpen">([\s\S]*?)<\/script>/i);
assert.ok(match, 'Tracked link course auto-open script must exist');
const allTrackedTargets = [
  'basic', 'basic-b2', 'basic-b3', 'basic-b4', 'basic-b5',
  'fundamental', 'fundamental-b2', 'fundamental-b3',
  'advanced', 'advance-fundamental', 'vsa'
];
for (const target of allTrackedTargets) {
  const observed = [];
  vm.runInNewContext(match[1], {
    location: { search: '?psp_enroll=' + encodeURIComponent(target) },
    window: { pspPublicCourseCTA(key) { observed.push(key); } },
    document: { readyState: 'complete' },
    URLSearchParams,
    setTimeout(fn) { fn(); }
  }, { timeout: 1000 });
  assert.deepEqual(observed, [target], target + ' referral link must auto-open');
}
const noTargetActions = [];
vm.runInNewContext(match[1], {
  location: { search: '' },
  window: { pspPublicCourseCTA(key) { noTargetActions.push(key); } },
  document: { readyState: 'complete' },
  URLSearchParams,
  setTimeout(fn) { fn(); }
}, { timeout: 1000 });
assert.deepEqual(noTargetActions, [], 'Normal course visits must never auto-enroll');

for (const path of ['sign-in/index.html', 'sign-up/index.html']) {
  const html = fs.readFileSync(path, 'utf8');
  assert.match(html, /batch:'basic_b5'/, path + ' should write the active Basic cohort');
  assert.match(html, /await pspEnsureFreeSignupBatch\(data\.user,requestedCourse,fullName,phone\)/,
    path + ' should enroll the chosen free batch after signup');
  assert.match(html, /PSPTrack\?\.useAuthenticatedClient\?\.\(landingSb\)/,
    path + ' should record attribution as the authenticated user');
  assert.match(html, /enrollmentId:enrolled\.id/,
    path + ' should resolve assigned Team WhatsApp using the saved enrollment');
}
const freePage = fs.readFileSync('free-course/index.html', 'utf8');
assert.match(freePage, /course-auth-path-v207\.js/,
  'Free course entry should preserve auth and referral intent');
const tracker = fs.readFileSync('psp-link-tracking-v42.js', 'utf8');
assert.match(tracker, /useAuthenticatedClient/,
  'Tracker must accept the signed-in Supabase client');

const referralNumbers = {
  memoona: '923278401953',
  samiyafx: '923291220423',
  sofia: '601157898728'
};
context.location.search='?psp_course=basic-b4&psp_ref=memoona';
flow.remember('basic-b4');
assert.equal(new URL(flow.authUrl('basic-b4','signup'),'https://pipsepaisa.com').searchParams.get('ref'),'memoona','Explicit new URL must beat saved Samiya referral');

const trackContext={
  window:{},location:{pathname:'/sign-up/',search:''},localStorage:storage(),sessionStorage:storage(),
  URLSearchParams,URL,document:{title:'Test',referrer:''},navigator:{userAgent:'Test'},console
};
trackContext.localStorage.setItem('psp_link_attribution_v42',JSON.stringify({slug:'samiyafx',link_id:'old'}));
vm.runInNewContext(tracker,trackContext,{timeout:1000});
const track=trackContext.window.PSPTrack;
assert.equal(track.getAttribution(),null,'Previous browser-wide referral must not leak into a new tab');
track.restoreAttribution({slug:'samiyafx',link_id:'old'});
trackContext.location.search='?ref=memoona';
assert.equal(track.authMetadata().referral_slug,'memoona');
assert.equal(track.authMetadata().referral_link_id,null,'Old link ID must not follow a new slug');
track.restoreAttribution({slug:'samiyafx',link_id:'old'});
assert.equal(track.authMetadata().referral_slug,'memoona','A stale restore cannot overwrite the current URL');
const recorded=[];
track.useAuthenticatedClient({auth:{},async rpc(name,payload){
  if(name==='psp_my_referral_redirect_target_v76')return {data:[{link_slug:'sofia'}]};
  recorded.push(payload);return {data:[{event_recorded:true}]};
}});
await track.signup('test-user');
assert.equal(recorded[0].p_slug,'sofia','Signup tracking must use canonical server attribution');

const directSource=fs.readFileSync('psp-direct-signup-v1.js','utf8');
for(const [slug,number] of Object.entries(referralNumbers)){
  let staleLookup=0,cleared=0;
  const directContext={window:{PSPTrack:{getAttribution:()=>({slug:'samiyafx'}),clearAttribution(){cleared++;}}},URL,console,setTimeout};
  vm.runInNewContext(directSource,directContext,{timeout:1000});
  const client={async rpc(name){
    if(name==='psp_my_client_identity')return {data:[{client_id:'TEST'}]};
    if(name==='psp_my_referral_redirect_target_v76')return {data:[{link_slug:slug,whatsapp_number:number}]};
    if(name==='psp_referral_redirect_target'){staleLookup++;return {data:[{whatsapp_number:referralNumbers.samiyafx}]};}
    throw Error('Unexpected RPC '+name);
  }};
  const target=await directContext.window.PSPPostSignup.resolve(client,'test-user');
  assert.ok(target.url.startsWith('https://wa.me/'+number+'?'),slug+' must redirect only to its own number');
  assert.equal(staleLookup,0);
  assert.equal(cleared,1);
  const failure=await directContext.window.PSPPostSignup.resolve({async rpc(name){
    if(name==='psp_my_client_identity')return {data:[{client_id:'TEST'}]};
    if(name==='psp_my_referral_redirect_target_v76')return {error:{message:'temporary failure'}};
    staleLookup++;return {data:[{whatsapp_number:referralNumbers.samiyafx}]};
  }},'test-user');
  assert.equal(failure.mode,'no_team','Authenticated redirect failure must not fall back to another team member');
  assert.equal(staleLookup,0);
}

console.log('Team referral enrollment regression checks passed');
