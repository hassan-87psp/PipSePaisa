(function(){
  'use strict';

  const SUPABASE_URL='https://etfolhinohgmskbfjoyh.supabase.co';
  const SUPABASE_KEY='sb_publishable_LgmfuH2ePiY8fxNGs7nTTA_FSS_oPBw';
  const ATTR_KEY='psp_link_attribution_v42';
  const VISITOR_KEY='psp_visitor_id_v42';
  const SESSION_KEY='psp_session_id_v42';
  let clientPromise=null;
  let authenticatedClient=null; // V20261026: bound to the real signed-in user

  function makeId(prefix){
    try{return prefix+(crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)+Date.now().toString(36));}
    catch(_){return prefix+Math.random().toString(36).slice(2)+Date.now().toString(36);}
  }
  function storageGet(store,key){try{return store.getItem(key)||'';}catch(_){return '';}}
  function storageSet(store,key,value){try{store.setItem(key,value);}catch(_){}}
  function getVisitorId(){
    let id=storageGet(localStorage,VISITOR_KEY);
    if(!id){id=makeId('v_');storageSet(localStorage,VISITOR_KEY,id);}
    return id;
  }
  function getSessionId(){
    let id=storageGet(sessionStorage,SESSION_KEY);
    if(!id){id=makeId('s_');storageSet(sessionStorage,SESSION_KEY,id);}
    return id;
  }
  // Referral intent is tab-scoped. Never inherit another tab's historic referral.
  function getAttribution(){
    let current=null;
    try{current=JSON.parse(storageGet(sessionStorage,ATTR_KEY)||'null');}catch(_){}
    try{
      const q=new URLSearchParams(location.search);
      const slug=cleanSlug(q.get('ref')||q.get('psp_ref'));
      if(slug&&slug!==cleanSlug(current?.slug))return {slug,source:q.get('utm_source'),campaign:q.get('utm_campaign'),medium:q.get('utm_medium')};
    }catch(_){}
    return current;
  }
  function saveAttribution(value){
    const current=getAttribution()||{};
    const slug=cleanSlug(value?.slug);
    const base=slug&&slug!==cleanSlug(current.slug)?{}:current;
    const next={...base,...value,first_seen_at:base.first_seen_at||new Date().toISOString(),last_seen_at:new Date().toISOString()};
    storageSet(sessionStorage,ATTR_KEY,JSON.stringify(next));
    return next;
  }
  function loadScript(src){
    return new Promise((resolve,reject)=>{
      const existing=[...document.scripts].find(s=>s.src&&s.src.includes('@supabase/supabase-js'));
      if(existing){
        if(window.supabase?.createClient)return resolve();
        existing.addEventListener('load',resolve,{once:true});
        existing.addEventListener('error',reject,{once:true});
        return;
      }
      const script=document.createElement('script');
      script.src=src;script.async=true;
      script.onload=resolve;script.onerror=reject;
      document.head.appendChild(script);
    });
  }
  async function getClient(){
    // V494: prefer the site's authenticated Supabase client when available.
    // psp_record_tracked_link_event intentionally trusts auth.uid(), not a
    // browser-supplied user UUID. Using the signed-in client keeps signup /
    // enrollment attribution bound to the real authenticated user.
    if(window.sb?.auth&&typeof window.sb.rpc==='function')return window.sb;
    if(authenticatedClient?.auth&&typeof authenticatedClient.rpc==='function')return authenticatedClient;
    if(window.__pspTrackingSupabase)return window.__pspTrackingSupabase;
    if(clientPromise)return clientPromise;
    clientPromise=(async()=>{
      if(!window.supabase?.createClient){
        await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
      }
      if(!window.supabase?.createClient)throw new Error('Tracking client unavailable.');
      window.__pspTrackingSupabase=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{
        auth:{storageKey:'pipsepaisa-tracking-auth-v42',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
      });
      return window.__pspTrackingSupabase;
    })();
    return clientPromise;
  }
  function cleanSlug(value){return String(value||'').trim().toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,80);}
  function canonicalLegacyEnrollmentFromSlug(slug){
    // V484: these four historical Team links were shared with a wrong
    // Fundamental B2 destination. Correct the course synchronously before
    // page-level enrollment code can act on the stale query string.
    return ({
      '125143':'basic-b3',
      '18790':'basic-b3',
      'as891023':'basic-b3',
      '89a4wh':'basic-b3'
    })[cleanSlug(slug)]||'';
  }
  function redirectLegacyEnrollmentImmediately(slug){
    try{
      const canonical=canonicalLegacyEnrollmentFromSlug(slug);
      if(!canonical)return false;
      const url=new URL(location.href);
      const current=String(url.searchParams.get('psp_enroll')||'').trim().toLowerCase();
      if(!current||current===canonical)return false;
      url.searchParams.set('psp_enroll',canonical);
      location.replace(url.pathname+(url.search?'?'+url.searchParams.toString():'')+url.hash);
      return true;
    }catch(_){return false;}
  }
  function redirectToCanonicalEnrollment(row,slug,source,medium,campaign){
    try{
      const raw=String(row?.destination_path||'').trim();
      if(!raw)return false;
      const target=new URL(raw,location.origin);
      if(target.origin!==location.origin)return false;
      const current=new URL(location.href);
      const targetEnroll=String(target.searchParams.get('psp_enroll')||'').trim().toLowerCase();
      const currentEnroll=String(current.searchParams.get('psp_enroll')||'').trim().toLowerCase();
      if(!targetEnroll||!currentEnroll||targetEnroll===currentEnroll)return false;
      target.searchParams.set('ref',slug);
      if(source)target.searchParams.set('utm_source',source);
      if(medium)target.searchParams.set('utm_medium',medium);
      if(campaign)target.searchParams.set('utm_campaign',campaign);
      target.hash=current.hash;
      location.replace(target.pathname+(target.search?'?'+target.searchParams.toString():'')+target.hash);
      return true;
    }catch(_){return false;}
  }
  function cleanTrackingParams(){
    try{
      const url=new URL(location.href);
      ['ref','psp_ref','utm_source','utm_medium','utm_campaign','utm_content'].forEach(k=>url.searchParams.delete(k));
      history.replaceState(history.state,'',url.pathname+(url.search?'?'+url.searchParams.toString():'')+url.hash);
    }catch(_){ }
  }
  async function record(eventType, options={}){
    const attr=getAttribution();
    let slug=cleanSlug(options.slug||attr?.slug);
    try{
      const client=await getClient();
      if(eventType==='signup'&&options.userId){
        // The server owns signup attribution, not mutable browser storage.
        const {data,error}=await client.rpc('psp_my_referral_redirect_target_v76');
        if(error)return {ok:false,error};
        slug=cleanSlug((Array.isArray(data)?data[0]:data)?.link_slug);
      }
      if(!slug)return {ok:false,skipped:true,reason:'no-attribution'};
      const payload={
        p_slug:slug,
        p_event_type:eventType,
        p_visitor_id:getVisitorId(),
        p_session_id:getSessionId(),
        p_user_id:options.userId||null,
        p_course_key:options.courseKey||null,
        p_page_path:location.pathname+location.search,
        p_referrer:document.referrer||null,
        p_user_agent:navigator.userAgent||null,
        p_metadata:{
          title:document.title||'',
          source:attr?.source||options.source||null,
          campaign:attr?.campaign||options.campaign||null,
          ...(options.metadata||{})
        }
      };
      const {data,error}=await client.rpc('psp_record_tracked_link_event',payload);
      if(error)throw error;
      const row=Array.isArray(data)?data[0]:data;
      if(row&&cleanSlug(getAttribution()?.slug)===slug){
        saveAttribution({
          slug,
          link_id:row.link_id||attr?.link_id||null,
          name:row.link_name||attr?.name||null,
          destination_path:row.destination_path||attr?.destination_path||null,
          source:row.source||attr?.source||null,
          campaign:row.campaign||attr?.campaign||null
        });
      }
      try{
        if(typeof window.gtag==='function')window.gtag('event','psp_'+eventType,{link_slug:slug,course_key:options.courseKey||undefined});
      }catch(_){ }
      return {ok:true,row,recorded:row?.event_recorded!==false};
    }catch(error){
      console.warn('PipSePaisa link tracking skipped:',error?.message||error);
      return {ok:false,error};
    }
  }
  async function captureFromUrl(){
    let params;
    try{params=new URLSearchParams(location.search);}catch(_){return;}
    const slug=cleanSlug(params.get('ref')||params.get('psp_ref'));
    if(!slug)return;
    if(redirectLegacyEnrollmentImmediately(slug))return;
    const source=(params.get('utm_source')||'').trim()||null;
    const medium=(params.get('utm_medium')||'').trim()||null;
    const campaign=(params.get('utm_campaign')||'').trim()||null;
    const sessionFlag='psp_link_click_recorded_'+slug;
    // V479: the URL itself is authoritative immediately. This closes the
    // page-load race where an older manager could remain in localStorage until
    // the async tracking RPC finished.
    saveAttribution({
      slug,
      source,
      campaign,
      medium,
      entry_path:location.pathname
    });
    if(storageGet(sessionStorage,sessionFlag)==='1'){
      // V477: a repeated manager link in the same browser session must still
      // become the active attribution. Only suppress the duplicate click event.
      try{
        const client=await getClient();
        const {data,error}=await client.rpc('psp_resolve_tracked_link',{p_slug:slug});
        if(error)throw error;
        const row=Array.isArray(data)?data[0]:data;
        if(row&&cleanSlug(getAttribution()?.slug)===slug){
          saveAttribution({
            slug,
            link_id:row.link_id||null,
            name:row.link_name||null,
            destination_path:row.destination_path||location.pathname,
            source:row.source||source,
            campaign:row.campaign||campaign,
            medium,
            entry_path:location.pathname
          });
          if(redirectToCanonicalEnrollment(row,slug,row.source||source,medium,row.campaign||campaign))return;
        }
      }catch(error){
        console.warn('PipSePaisa attribution restore skipped:',error?.message||error);
      }
      if(cleanSlug(getAttribution()?.slug)===slug)cleanTrackingParams();
      return;
    }
    const result=await record('click',{slug,source,campaign,metadata:{medium,entry_path:location.pathname}});
    if(cleanSlug(getAttribution()?.slug)!==slug)return;
    if(result.ok&&result.row){
      saveAttribution({
        slug,
        link_id:result.row.link_id||null,
        name:result.row.link_name||null,
        destination_path:result.row.destination_path||location.pathname,
        source:result.row.source||source,
        campaign:result.row.campaign||campaign,
        medium,
        entry_path:location.pathname
      });
      storageSet(sessionStorage,sessionFlag,'1');
      if(redirectToCanonicalEnrollment(result.row,slug,result.row.source||source,medium,result.row.campaign||campaign))return;
    }
    // Invalid or disabled references never block the normal website page.
    cleanTrackingParams();
  }
  function authMetadata(){
    const a=getAttribution();
    if(!a?.slug)return {};
    return {
      referral_slug:a.slug,
      referral_source:a.source||null,
      referral_campaign:a.campaign||null,
      referral_link_id:a.link_id||null
    };
  }

  window.PSPTrack={
    getAttribution,
    useAuthenticatedClient:function(value){
      if(value?.auth&&typeof value.rpc==='function'){authenticatedClient=value;return true;}
      return false;
    },
    restoreAttribution:function(value){
      const current=getAttribution();
      if(current?.slug&&cleanSlug(value?.slug)!==cleanSlug(current.slug))return current;
      return saveAttribution(value||{});
    },
    clearAttribution:function(){try{sessionStorage.removeItem(ATTR_KEY);localStorage.removeItem(ATTR_KEY);}catch(_){}},
    authMetadata,
    record,
    signup:function(userId){return record('signup',{userId:userId||null});},
    enrollment:function(courseKey,userId,metadata){return record('enrollment',{courseKey,userId:userId||null,metadata:metadata||{}});},
    captureFromUrl,
    visitorId:getVisitorId,
    sessionId:getSessionId
  };

  // V484: start attribution/canonical-link handling immediately instead of
  // waiting for DOMContentLoaded, so stale shared URLs cannot win the race.
  captureFromUrl();
})();
