(function(){
'use strict';
if(window.PSPCourseAuthFlow)return;
const STORE='psp_course_auth_intent_v207';
const VALID=new Set(['basic-b5','fundamental-b3','advanced','advance-fundamental','vsa']);
const SUPABASE_URL='https://etfolhinohgmskbfjoyh.supabase.co';
const SUPABASE_KEY='sb_publishable_LgmfuH2ePiY8fxNGs7nTTA_FSS_oPBw';
let client=null;
function cleanKey(v){v=String(v||'').trim().toLowerCase();if(v==='basic'||v==='basic-b2'||v==='basic-batch-2'||v==='basic-b3'||v==='basic-b4')v='basic-b5';if(v==='fundamental'||v==='fundamental-b1'||v==='fundamental-b2')v='fundamental-b3';return VALID.has(v)?v:'';}
function safeParse(v){try{return JSON.parse(v||'null')}catch(_){return null}}
function readStored(){return safeParse(sessionStorage.getItem(STORE));}
function rawTracking(){try{const q=new URLSearchParams(location.search),out={};['ref','psp_ref','utm_source','utm_medium','utm_campaign','utm_content'].forEach(k=>{const v=q.get(k);if(v)out[k]=v});return out}catch(_){return {}}}
function currentFromUrl(){try{const q=new URLSearchParams(location.search);return cleanKey(q.get('psp_course')||q.get('psp_enroll'));}catch(_){return '';}}
function remember(key){
  key=cleanKey(key);if(!key)return null;
  const attr=window.PSPTrack?.getAttribution?.()||null;
  const prior=readStored()||{};
  const raw=rawTracking();
  const referralSlug=String(raw.ref||raw.psp_ref||attr?.slug||'').trim();
  const same=referralSlug&&referralSlug===String(prior?.attribution?.slug||prior?.tracking?.ref||prior?.tracking?.psp_ref||'');
  const tracking={...(same?prior.tracking||{}:{}),...raw};
  delete tracking.ref;delete tracking.psp_ref;
  if(referralSlug)tracking.ref=referralSlug;
  const attribution=referralSlug?{...(attr?.slug===referralSlug?attr:{}),slug:referralSlug}:null;
  const data={key,created_at:new Date().toISOString(),source_path:location.pathname,attribution,tracking};
  try{sessionStorage.setItem(STORE,JSON.stringify(data));localStorage.removeItem(STORE);}catch(_){}
  return data;
}
function isReferralIntent(intent){
  const live=window.PSPTrack?.getAttribution?.()||null;
  const t=intent?.tracking||{};
  return !!(t.ref||t.psp_ref||intent?.attribution?.slug||live?.slug);
}
function read(){const key=currentFromUrl();if(key)return remember(key);const saved=readStored();return saved&&cleanKey(saved.key)?saved:null;}
function clear(){try{sessionStorage.removeItem(STORE);localStorage.removeItem(STORE);}catch(_){}}
function restoreAttribution(intent){try{const live=window.PSPTrack?.getAttribution?.();if(intent?.attribution&&(!live?.slug||live.slug===intent.attribution.slug)&&window.PSPTrack?.restoreAttribution)window.PSPTrack.restoreAttribution(intent.attribution);}catch(_){} }
function authUrl(key,mode){key=cleanKey(key);const q=new URLSearchParams();q.set('psp_course',key);q.set('psp_auth',mode==='signup'?'signup':'login');const saved=readStored();const raw=rawTracking();const tracking={...(saved?.tracking||{}),...raw};if(raw.ref||raw.psp_ref)tracking.ref=raw.ref||raw.psp_ref;else if(tracking.psp_ref&&!tracking.ref)tracking.ref=tracking.psp_ref;delete tracking.psp_ref;Object.entries(tracking).forEach(([k,v])=>{if(v)q.set(k,String(v))});return '/sign-in?'+q.toString();}
function appUrl(key){key=cleanKey(key);const q=new URLSearchParams();q.set('open','mycourses');q.set('psp_enroll',key);q.set('psp_course_from_auth','1');return '/my-courses/?'+q.toString();}
function getClient(){
  if(window.sb?.auth)return window.sb;
  if(client)return client;
  // Public course catalog and auth CTA share the same persisted session client.
  if(window.__pspCourseUserAuthClientV1?.auth)return client=window.__pspCourseUserAuthClientV1;
  if(!window.supabase?.createClient)return null;
  client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{storageKey:'pipsepaisa-user-auth-v2',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  window.__pspCourseUserAuthClientV1=client;
  return client;
}
async function hasSession(){try{const sb=getClient();if(!sb)return false;const {data}=await sb.auth.getSession();return !!data?.session?.user;}catch(_){return false}}
async function cta(key){
  key=cleanKey(key);if(!key)return false;
  if(key==='fundamental-b3'){
    let open=false;
    try{const sb=getClient();if(sb){const {data,error}=await sb.from('courses').select('enrollment_open').eq('course_key','fundamental').maybeSingle();open=!error&&data?.enrollment_open===true;}}catch(_){}
    if(!open){clear();window.alert('Fundamental course enrollment is currently closed. Existing students can access My Courses.');return false;}
  }
  const intent=remember(key);restoreAttribution(intent);
  if(await hasSession()){
    if(typeof window.openCourseEnrollment==='function'){window.openCourseEnrollment(key);return true;}
    location.assign(appUrl(key));return true;
  }
  location.assign(authUrl(key,isReferralIntent(intent)?'signup':'login'));return true;
}
function afterAuth(){
  // V498: never resume a stale saved course during a normal login.
  // A course continuation is valid only when this auth page was opened with
  // an explicit course parameter by the course CTA flow.
  const key=currentFromUrl();
  if(!key){clear();return '';}
  const intent=remember(key);
  restoreAttribution(intent);
  return appUrl(key);
}
window.PSPCourseAuthFlow={cleanKey,remember,read,clear,restoreAttribution,authUrl,appUrl,afterAuth,hasSession,cta};
window.pspPublicCourseCTA=function(key){return cta(key)};
})();
