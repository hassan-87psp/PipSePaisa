(function(){
'use strict';

const defaults={
  basic:{
    key:'basic',displayOrder:3,enrollmentKey:'basic-b5',enrollmentDbKey:'basic',batchKey:'basic_b5',batchLabel:'Batch 5',zoomEnabled:false,title:'Basic Forex Course',price:0,oldPrice:0,type:'free',level:'Beginner',badge:'FREE BASIC COURSE',
    thumbnail:'basic-course-thumbnail.webp',
    short:'Build a strong foundation in Forex trading, technical analysis, candlestick behaviour, indicators and high-probability trading strategies.',
    description:'A structured 5-module beginner program designed to help new traders understand financial markets, read price behaviour, use technical tools correctly and build a practical trading edge.',
    descriptionExtra:'Each module follows a clear learning path with practical market examples, defined objectives and expected outcomes. Batch 5 starts fresh with new enrollments.',
    included:['5 structured modules','Beginner-friendly practical learning','Mobile and desktop access','Progress saved in your account'],
    contentNote:'One module opens at a time',
    secureNote:'Direct account-linked enrollment',
    learningHeading:"What you'll learn",outcomesHeading:'Course Outcomes',contentHeading:'Course content',requirementsHeading:'Requirements',audienceHeading:'Who this course is for',descriptionHeading:'Description',relatedHeading:'Other PipSePaisa Courses',
    requirements:['This course is suitable even if you are completely new to forex.','A mobile phone or computer with internet access.','A willingness to practise on a demo account and follow risk-management rules.'],
    audience:['Complete beginners starting their Forex journey.','Traders who want to rebuild their foundation correctly.','Students who prefer structured, practical learning.'],
    modules:[
      {title:"FINANCIAL MARKETS BLUEPRINT",duration:'90 min',summary:"Understanding the Ecosystem of Global Financial Markets",scheduled_at:null,points:["Global financial markets", "Forex ecosystem", "Market participants"]},
      {title:"THE LANGUAGE OF PRICE INTELLIGENCE",duration:'90 min',summary:"Mastering Technical Analysis",scheduled_at:null,points:["Support & resistance", "Trend lines and structure", "Technical analysis foundations"]},
      {title:"DECODING AND DISSECTING CANDLESTICKS",duration:'90 min',summary:"Cracking the Hidden Price Behaviors",scheduled_at:null,points:["Candlestick structure", "Price behaviour", "Rejection and momentum"]},
      {title:"EXPLORING TRADER'S TOOLKIT",duration:'90 min',summary:"Mastering Technical Indicators",scheduled_at:null,points:["Technical indicators", "Confirmation tools", "Indicator interpretation"]},
      {title:"BUILDING YOUR TRADING EDGE",duration:'90 min',summary:"Developing High-Probability Trading Strategies",scheduled_at:null,points:["Strategy development", "High-probability setups", "Entry and exit rules"]}
    ],
    learn:['Understand the ecosystem of global financial markets.','Build a strong technical-analysis foundation.','Read candlestick behaviour and hidden price clues.','Use technical indicators as confirmation tools.','Develop a high-probability trading strategy with clear rules.'],
    achievement:['Understand how financial markets and Forex connect.','Read price action and candlestick behaviour with more clarity.','Use technical-analysis tools in a practical way.','Combine indicators with price behaviour instead of depending on them.','Build a structured trading edge for continued learning.']
  },
  fundamental:{
    key:'fundamental',displayOrder:4,enrollmentKey:'fundamental-b3',enrollmentDbKey:'fundamental',batchKey:'fundamental_b3',batchLabel:'Batch 3',zoomEnabled:false,title:'Fundamental Forex Course',price:0,oldPrice:0,type:'free',level:'Beginner',badge:'100% FREE COURSE',
    thumbnail:'fundamental-course-thumbnail.png',mentorImage:'ghulam-abbas.png',mentorName:'Sir Malik Ghulam Abbas',mentorTitle:'Fundamental Expert & Trainer',
    short:'Learn how economic events, central banks and FOMC decisions influence Forex markets and create trading opportunities.',
    description:'Build a strong foundation in Forex fundamentals by understanding economic events, central bank decisions and major market-moving factors. This course helps beginners learn how fundamental analysis supports smarter trading decisions.',
    descriptionExtra:'Three focused sessions explain the key fundamental drivers in a simple, practical way so traders can follow important market events with better clarity.',
    included:['3 focused sessions','100% free learning','Fundamental market knowledge','Mobile and desktop access'],
    contentNote:'3 focused sessions',secureNote:'Direct account-linked enrollment',
    learningHeading:"What you'll learn",outcomesHeading:'Course Outcomes',contentHeading:'Course content',requirementsHeading:'Requirements',audienceHeading:'Who this course is for',descriptionHeading:'Description',relatedHeading:'Other PipSePaisa Courses',
    requirements:['No previous fundamental-analysis experience is required.','A mobile phone or computer with internet access.','Basic interest in understanding what moves Forex markets.'],
    audience:['Beginner traders who want to understand fundamental analysis.','Technical traders who want stronger market context.','Students who want to understand economic events and central-bank decisions.'],
    modules:[
      {title:'TRADING WITH THE ECONOMIC CALENDAR',duration:'90 min',summary:'Identify Potential Trade Setups Using Key Economic Events',scheduled_at:null,points:['Read high-impact economic events','Understand event timing and expectations','Identify potential trade opportunities']},
      {title:'CENTRAL BANKS & MARKET IMPACT',duration:'90 min',summary:'Understand How Central Bank Policies Influence Forex Markets',scheduled_at:null,points:['Understand central-bank policy','Learn the role of interest-rate decisions','Recognize policy impact on currencies']},
      {title:'DECODING THE FOMC',duration:'90 min',summary:'Understand FOMC Decisions and Their Impact on Forex Trading',scheduled_at:null,points:['Understand what the FOMC is','Read key policy decisions','Connect FOMC outcomes with Forex movement']}
    ],
    learn:['Use the Economic Calendar to spot important market events.','Understand how Central Banks influence Forex markets.','Learn the impact of FOMC and major policy decisions.','Build a basic understanding of fundamental market drivers.'],
    achievement:['Understand the core concepts of Forex fundamental analysis.','Read important economic events with better clarity.','Recognize how news and policy decisions affect price movement.','Improve overall market understanding for better trading decisions.']
  },
  advanced:{
    key:'advanced',displayOrder:1,title:'Advanced Forex Course',price:150,oldPrice:250,type:'paid',level:'Advanced',badge:'ADVANCED PROFESSIONAL COURSE',
    thumbnail:'advanced-course-thumbnail.webp',
    short:'Develop a professional trading mindset and study advanced market behaviour, session timing, liquidity, correlations and strategy development.',
    description:'A professional program for serious traders who want to study institutional structure, liquidity, session behaviour, advanced risk management, macro analysis and precise execution models.',
    descriptionExtra:'Every module follows a clear learning path with practical market examples, defined objectives and expected outcomes. The goal is to help students understand the process rather than copy random trades.',
    included:['8 advanced modules','Institutional concepts & mentor guidance','Mobile and desktop access','Progress saved in your account'],
    contentNote:'One module opens at a time',
    secureNote:'Secure proof submission • Admin verification',
    learningHeading:"What you'll learn",outcomesHeading:'Course Outcomes',contentHeading:'Course content',requirementsHeading:'Requirements',audienceHeading:'Who this course is for',descriptionHeading:'Description',relatedHeading:'Other PipSePaisa Courses',
    requirements:['This course is suitable even if you are completely new to forex.','Completion of the Basic Forex Course is recommended.','Access to a charting platform and a demo trading account.'],
    audience:['Intermediate traders seeking professional structure.','Traders struggling with consistency and execution.','Students who want institutional concepts and advanced risk management.'],
    modules:[
      {title:'Think Like a Professional Trader',duration:'90 min',summary:'Professional Mindset, Discipline & High-Performance Trading Habits',points:['Professional trading mindset','Discipline and routine','High-performance habits']},
      {title:'Mastering the Forex Clock',duration:'90 min',summary:'How Trading Sessions, Liquidity & Timing Create Trading Opportunities',points:['Asian, London and New York sessions','Liquidity windows','Timing high-probability opportunities']},
      {title:'Follow the Currency Flow',duration:'90 min',summary:'Using Currency Indices to Identify Strength, Weakness & Major Trends',points:['Currency strength and weakness','Currency indices','Major directional trends']},
      {title:'The Confluence Edge',duration:'90 min',summary:'Using Correlations to Confirm Direction & Increase Trading Probability',points:['Correlation analysis','Directional confirmation','Confluence-based probability']},
      {title:'Order Flow Mastery',duration:'90 min',summary:'Understanding Forex Market Microstructure, Liquidity & Order Flow',points:['Market microstructure','Liquidity behaviour','Order-flow confirmation']},
      {title:'Make Money with Market Pulse',duration:'90 min',summary:'Analyzing Market Sentiment',points:['Market sentiment','Risk-on and risk-off behaviour','Sentiment confirmation']},
      {title:'The Professional Trading Playbook',duration:'90 min',summary:'High-Probability Setups, Confluence & Trade Planning',points:['High-probability setups','Trade planning','Entry and exit preparation']},
      {title:'Uncovering the Secrets of Profitable Trading',duration:'90 min',summary:'Advanced Execution, Position Management & Strategy Integration',points:['Advanced execution','Position management','Strategy integration']}
    ],

    learn:['Map advanced market structure and institutional liquidity.','Select stronger opportunities using session timing and volatility.','Combine supply, demand, order flow and multi-timeframe confirmation.','Use correlations and currency strength to improve directional bias.','Manage positions, partial profits and portfolio exposure professionally.','Build and review a complete trading playbook using performance data.'],
    achievement:['Read institutional structure and liquidity with greater clarity.','Build high-quality entry models using confirmation and timing.','Combine order flow, supply, demand and multi-timeframe analysis.','Improve risk, exposure and position-management decisions.','Use correlations and macro context to strengthen directional bias.','Create and review a professional, repeatable trading playbook.']
  }
};


const FREE_WEBINAR_SCHEDULES={basic:[],fundamental:[]};
const FREE_SCHEDULE_BY_NUMBER={
  basic:new Map(FREE_WEBINAR_SCHEDULES.basic.map(x=>[x.class_number,x])),
  fundamental:new Map(FREE_WEBINAR_SCHEDULES.fundamental.map(x=>[x.class_number,x]))
};
const CLASS_COMPLETION_GRACE_MS=3*60*60*1000;
function freeScheduleRow(key,n){return FREE_SCHEDULE_BY_NUMBER[key]?.get(Number(n))||null;}
function basicScheduleRow(n){return freeScheduleRow('basic',n);}
function classIsCompleted(row){const d=row&&row.scheduled_at?new Date(row.scheduled_at):null;return !!(d&&Number.isFinite(d.getTime())&&Date.now()>d.getTime()+CLASS_COMPLETION_GRACE_MS);}
function classScheduleText(row){
  const d=row&&row.scheduled_at?new Date(row.scheduled_at):null;if(!d||!Number.isFinite(d.getTime()))return 'Date & time to be announced';
  try{const date=d.toLocaleDateString('en-GB',{timeZone:'Asia/Karachi',day:'2-digit',month:'short',year:'numeric'});const time=d.toLocaleTimeString('en-US',{timeZone:'Asia/Karachi',hour:'numeric',minute:'2-digit',hour12:true});return `${date} • ${time} PKT`;}catch(_){return String(row.scheduled_at||'');}
}

let courseData={basic:{...defaults.basic},fundamental:{...defaults.fundamental},advanced:{...defaults.advanced}};
let enrollmentState={basic:'not_enrolled',fundamental:'not_enrolled',advanced:'not_enrolled'};
let enrollmentRows={};
let courseClasses={basic:[],fundamental:[],advanced:[]};
let currentCourse=null;
let detailRenderToken=0;
let marketplaceFilter='all';
let marketplaceSearch='';
let marketplaceSort='recommended';

function esc(v){return String(v==null?'':v).replace(/[&<>'"]/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[s]));}
function client(){try{return window.sb||(typeof sb!=='undefined'?sb:null)}catch(_){return null}}
function enrollmentKeyFor(key){const c=courseData&&courseData[key];return String(c&&c.enrollmentKey||key||'').trim();}
function enrollmentDbKeyFor(key){const c=courseData&&courseData[key];return String(c&&c.enrollmentDbKey||c&&c.enrollmentKey||key||'').trim();}
function enrollmentBatchKeyFor(key){const c=courseData&&courseData[key];return String(c&&c.batchKey||'').trim();}
function displayKeyForEnrollment(key){key=String(key||'').trim().toLowerCase();if(key==='basic-b5'||key==='basic-b4'||key==='basic-b3'||key==='basic-b2')return'basic';if(key==='fundamental-b2'||key==='fundamental-b3')return'fundamental';return key;}
function systemThumbnail(key){if(key==='vsa')return'assets/courses/vsa-course-banner.svg?v=20261020';if(key==='advanced')return'advanced-course-thumbnail.webp?v=20260911-v222';if(key==='fundamental')return'fundamental-course-thumbnail.png?v=20260911-v222';if(key==='advance-fundamental'||key==='advanced-fundamental')return'assets/courses/advance-fundamental-thumbnail.png?v=20260911-v222';return'basic-course-thumbnail.webp?v=20260911-v222';}
function resolveThumbnail(key,value){
  const raw=String(value||'').trim();
  if(!raw||/service-banners\/forex-education/i.test(raw)||/^(?:\.\/)?course-thumbnails\//i.test(raw)||/(?:^|\/)basic-course-thumbnail\.webp(?:\?|$)/i.test(raw)||/(?:^|\/)advanced-course-thumbnail\.webp(?:\?|$)/i.test(raw)||/(?:^|\/)fundamental-course-thumbnail\.(?:png|webp)(?:\?|$)/i.test(raw))return systemThumbnail(key);
  return raw;
}
function thumbAttrs(c,label){
  const fallback=systemThumbnail(c.key);
  return `src="${esc(resolveThumbnail(c.key,c.thumbnail))}" alt="${esc(label)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fallback}'"`;
}
function canonicalModules(key,items){
  const base=defaults[key].modules;
  if(!Array.isArray(items)||!items.length)return base;
  const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const map=new Map(items.map(x=>[norm(x&&x.title),x]));
  return base.map(b=>{const row={...b,...(map.get(norm(b.title))||{})};if(key==='basic'||key==='fundamental')row.scheduled_at=null;return row;});
}

function normalize(row,key){
  if(!row)return 'not_enrolled';
  const provider=String(row.payment_provider||'').trim().toLowerCase();
  const method=String(row.payment_method||'').trim().toLowerCase();
  const ps=String(row.provider_status||'').trim().toLowerCase();
  const payStatus=String(row.payment_status||'').trim().toLowerCase();
  const enrollStatus=String(row.enrollment_status||'').trim().toLowerCase();
  const infinity=provider==='infinity'||method.includes('local bank');
  const paid=(courseData&&courseData[key]?.type==='paid')||String(row.course_type||'').trim().toLowerCase()==='paid'||Number(row.price||0)>0;
  const providerSuccess=['accepted','approved','success','successful','completed','complete','paid','captured','confirmed','verified','settled'].includes(ps);
  const providerRejected=['failed','failure','rejected','declined','cancelled','canceled','void','reversed'].includes(ps);

  if(payStatus==='revoked'||enrollStatus==='cancelled')return 'revoked';
  if(enrollStatus==='rejected'||payStatus==='rejected'||(infinity&&providerRejected))return 'rejected';
  if(infinity&&ps==='expired')return 'expired';

  // Paid access is payment-authoritative. enrollment_status='enrolled' alone must
  // never unlock a paid course because legacy/free-course triggers can leave stale flags.
  if(paid){
    if(payStatus==='approved'||payStatus==='paid'||providerSuccess)return 'approved';
    if(infinity&&(payStatus==='pending'||enrollStatus==='pending'||['initiated','created','submitted','pending','processing','waiting','awaiting','in_process','queued'].includes(ps)))return 'processing';
    if(payStatus==='pending'||enrollStatus==='pending'||row.id)return 'pending';
    return 'not_enrolled';
  }

  if(enrollStatus==='enrolled'||payStatus==='approved'||payStatus==='paid'||providerSuccess)return 'approved';
  if(payStatus==='pending'||enrollStatus==='pending')return 'pending';
  if(key==='basic'&&row.id)return 'approved';
  return 'not_enrolled';
}
async function reconcileMyInfinity(){
  const db=client();if(!db||!db.auth?.getSession)return;
  try{
    const s=await db.auth.getSession();
    if(!s?.data?.session?.user?.id)return;
    await db.rpc('psp_reconcile_my_infinity_payments');
  }catch(_){ }
}
async function getEnrollment(key){
  const db=client();if(!db)return null;
  try{
    const s=await db.auth.getSession();const user=s?.data?.session?.user;if(!user)return null;
    const enrollmentKey=enrollmentDbKeyFor(key),batchKey=enrollmentBatchKeyFor(key);
    const find=async(batch)=>{let q=db.from('course_enrollments').select('*').eq('user_id',user.id);
      q=key==='basic'?q.in('course_key',['basic','basic-b2']):q.eq('course_key',enrollmentKey);
      if(batch)q=q.eq('psp_batch_key',batch);
      return q.order('created_at',{ascending:false}).limit(1).maybeSingle();
    };
    let r=await find(batchKey);
    if(key==='basic'&&batchKey==='basic_b5'&&!r.error&&!r.data)r=await find('basic_b4');
    if(r.error&&!/0 rows|no rows/i.test(r.error.message||''))throw r.error;
    return r.data||null;
  }catch(e){console.warn('Course enrollment state unavailable',e);return null;}
}
function defaultClasses(key){
  if(FREE_WEBINAR_SCHEDULES[key])return FREE_WEBINAR_SCHEDULES[key].map(row=>({...row,zoom_url:row.join_url,registration_status:'ready',zoom_error_message:''}));
  const mods=Array.isArray(courseData[key]?.modules)?courseData[key].modules:[];
  return mods.map((m,index)=>({course_key:key,class_number:index+1,title:m?.title||`Class ${index+1}`,zoom_url:'',join_url:'',registration_status:'not_registered',scheduled_at:null,zoom_error_message:'',is_active:true}));
}
async function loadCourseClasses(){
  courseClasses={};
  Object.keys(courseData).forEach(key=>{courseClasses[key]=defaultClasses(key);});
  const db=client();if(!db)return;

  try{
    const r=await db.from('course_classes').select('*').order('course_key',{ascending:true}).order('class_number',{ascending:true});
    if(!r.error){
      Object.keys(courseData).forEach(key=>{
        const rows=(r.data||[]).filter(x=>x.course_key===key&&x.is_active!==false);
        if(rows.length){
          const byNumber=new Map(rows.map(row=>[Number(row.class_number),row]));
          courseClasses[key]=defaultClasses(key).map(base=>{const row=byNumber.get(base.class_number)||{};return key==='basic'?({...base,...row,title:base.title,subtitle:base.subtitle,scheduled_at:base.scheduled_at}):({...base,...row});});
        }
      });
    }
  }catch(e){console.warn('Legacy course class metadata unavailable.',e);}

  if(courseData.basic?.zoomEnabled===false)return;

  try{
    const sessionResult=await db.auth.getSession();
    const user=sessionResult?.data?.session?.user;
    if(!user)return;

    const catalogResult=await db.from('zoom_webinar_catalog')
      .select('course_key,class_number,title,webinar_id,scheduled_at,is_active')
      .eq('course_key','basic')
      .eq('is_active',true)
      .order('class_number',{ascending:true});

    const registrationResult=await db.from('zoom_course_registrations')
      .select('course_key,class_number,title,webinar_id,scheduled_at,join_url,registration_status,zoom_error_message')
      .eq('user_id',user.id)
      .eq('course_key','basic')
      .order('class_number',{ascending:true});

    if(registrationResult.error)throw registrationResult.error;

    const catalogByNumber=new Map((catalogResult.data||[]).map(row=>[Number(row.class_number),row]));
    const registrationByNumber=new Map((registrationResult.data||[]).map(row=>[Number(row.class_number),row]));

    courseClasses.basic=defaultClasses('basic').map(base=>{
      const catalog=catalogByNumber.get(base.class_number)||{};
      const registration=registrationByNumber.get(base.class_number)||{};
      return {
        ...base,
        ...catalog,
        ...registration,
        title:base.title,
        subtitle:base.subtitle,
        scheduled_at:base.scheduled_at,
        zoom_url:registration.join_url||'',
        join_url:registration.join_url||'',
        registration_status:registration.registration_status||'not_registered',
        zoom_error_message:registration.zoom_error_message||''
      };
    });
  }catch(e){
    console.warn('Unique Zoom class links unavailable. Run SQL 63 and redeploy zoom-register-course V24.',e);
  }
}

async function loadCourseDataFresh(){
  const db=client();
  let rows=[];
  if(db){
    try{
      const r=await db.from('courses').select('*').order('display_order',{ascending:true});
      if(!r.error&&Array.isArray(r.data))rows=r.data;
      else if(r.error)console.warn('Course catalog sync skipped',r.error);
    }catch(e){console.warn('Course data sync skipped',e);}
  }

  const norm=v=>String(v||'').trim().toLowerCase();
  const slug=v=>norm(v).replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,52)||'course';
  const numberValue=(value,fallback)=>{if(value===null||value===undefined||value==='')return fallback;const n=Number(value);return Number.isFinite(n)&&n>=0?n:fallback;};
  const arrayValue=(value,fallback)=>Array.isArray(value)&&value.length?value:fallback;
  const genericModules=value=>{
    if(!Array.isArray(value))return [];
    return value.map((m,i)=>({
      title:String(m?.title||`Module ${i+1}`),
      duration:String(m?.duration||'90 min'),
      summary:String(m?.summary||''),
      points:Array.isArray(m?.points)?m.points.map(x=>String(x||'')).filter(Boolean):[]
    }));
  };

  // V223: resolve the four live courses by canonical key first and suppress
  // legacy duplicate rows (for example an old "ADVANCE COURSE" row). This keeps
  // My Courses at exactly one card per real course even when old catalog rows still
  // exist in Supabase.
  const keyOf=x=>norm(x&&x.course_key).replaceAll('_','-');
  const titleOf=x=>norm(x&&x.title).replace(/\s+/g,' ');
  const isBasicAlias=x=>keyOf(x)==='basic'||['basic forex course','basic course'].includes(titleOf(x));
  const isAdvancedAlias=x=>['advanced','advanced-course','advance-course'].includes(keyOf(x))||['advanced forex course','advance forex course','advance course','advanced course'].includes(titleOf(x));
  const isFundamentalAlias=x=>keyOf(x)==='fundamental'||titleOf(x)==='fundamental forex course';
  const isAdvanceFundamentalAlias=x=>['advance-fundamental','advanced-fundamental'].includes(keyOf(x))||['advance fundamental','advance fundamental trading course','advanced fundamental','advanced fundamental trading course'].includes(titleOf(x));

  const basic=rows.find(x=>keyOf(x)==='basic')||rows.find(isBasicAlias)||null;
  const adv=rows.find(x=>keyOf(x)==='advanced')||rows.find(x=>titleOf(x)==='advanced forex course')||rows.find(isAdvancedAlias)||null;
  const fundamental=rows.find(x=>keyOf(x)==='fundamental')||rows.find(isFundamentalAlias)||null;
  const advanceFundamental=rows.find(x=>keyOf(x)==='advance-fundamental')||rows.find(x=>keyOf(x)==='advanced-fundamental')||rows.find(isAdvanceFundamentalAlias)||null;

  const systemIds=new Set([basic&&String(basic.id),adv&&String(adv.id),fundamental&&String(fundamental.id)].filter(Boolean));
  const customRows=rows.filter(x=>{
    if(systemIds.has(String(x.id)))return false;
    if(isBasicAlias(x)||isAdvancedAlias(x)||isFundamentalAlias(x))return false;
    if(isAdvanceFundamentalAlias(x))return !!advanceFundamental&&String(x.id)===String(advanceFundamental.id);
    return true;
  });

  courseData={
    basic:{...defaults.basic,...(basic?{
      dbId:basic.id||'',title:'Basic Forex Course',enrollmentKey:'basic-b5',enrollmentDbKey:'basic',batchKey:'basic_b5',batchLabel:'Batch 5',zoomEnabled:false,mentorImage:'sajid-ghori.webp',
      short:defaults.basic.short,
      description:defaults.basic.description,
      descriptionExtra:defaults.basic.descriptionExtra,
      included:defaults.basic.included,
      contentNote:defaults.basic.contentNote,secureNote:defaults.basic.secureNote,
      level:defaults.basic.level,badge:defaults.basic.badge,
      thumbnail:resolveThumbnail('basic',basic.thumbnail),videoUrl:'',
      requirements:defaults.basic.requirements,
      audience:defaults.basic.audience,
      learn:defaults.basic.learn,
      achievement:defaults.basic.achievement,
      modules:canonicalModules('basic',defaults.basic.modules),
      accessLabel:basic.access_label||'FREE COURSE ACCESS',buyNote:basic.buy_note||'Complete the enrollment form and begin learning.',
      actionButtonText:basic.action_button_text||'',mentorName:basic.mentor_name||'Sajid Khan Ghori',mentorTitle:basic.mentor_title||'Asia Top Instructor',
      learningHeading:basic.learning_heading||defaults.basic.learningHeading,outcomesHeading:basic.outcomes_heading||defaults.basic.outcomesHeading,
      contentHeading:basic.content_heading||defaults.basic.contentHeading,requirementsHeading:basic.requirements_heading||defaults.basic.requirementsHeading,
      audienceHeading:basic.audience_heading||defaults.basic.audienceHeading,descriptionHeading:basic.description_heading||defaults.basic.descriptionHeading,
      relatedHeading:basic.related_heading||defaults.basic.relatedHeading,price:0,oldPrice:0,published:basic.is_published!==false
    }:{...defaults.basic,published:true,videoUrl:'',thumbnail:systemThumbnail('basic'),modules:canonicalModules('basic',defaults.basic.modules)})},

    fundamental:{...defaults.fundamental,...(fundamental?{
      dbId:fundamental.id||'',title:'Fundamental Forex Course',enrollmentKey:'fundamental-b3',enrollmentDbKey:'fundamental',batchKey:'fundamental_b3',batchLabel:'Batch 3',zoomEnabled:false,
      short:fundamental.short_description||fundamental.description||defaults.fundamental.short,
      description:fundamental.description||defaults.fundamental.description,
      descriptionExtra:fundamental.description_extra||defaults.fundamental.descriptionExtra,
      included:arrayValue(fundamental.included_items,defaults.fundamental.included),
      contentNote:fundamental.content_note||defaults.fundamental.contentNote,secureNote:fundamental.secure_note||defaults.fundamental.secureNote,
      level:fundamental.level||defaults.fundamental.level,badge:fundamental.course_badge||defaults.fundamental.badge,
      thumbnail:resolveThumbnail('fundamental',fundamental.thumbnail),mentorImage:'ghulam-abbas.png',videoUrl:'',
      requirements:arrayValue(fundamental.requirements,defaults.fundamental.requirements),audience:arrayValue(fundamental.audience,defaults.fundamental.audience),
      learn:arrayValue(fundamental.learning_outcomes,defaults.fundamental.learn),achievement:arrayValue(fundamental.achievement_outcomes,defaults.fundamental.achievement),
      modules:canonicalModules('fundamental',fundamental.modules_json),accessLabel:fundamental.access_label||'FREE FUNDAMENTAL COURSE ACCESS',
      buyNote:fundamental.buy_note||'Complete the free enrollment form and begin learning.',actionButtonText:fundamental.action_button_text||'',
      mentorName:fundamental.mentor_name||'Sir Malik Ghulam Abbas',mentorTitle:fundamental.mentor_title||'Fundamental Expert & Trainer',
      learningHeading:fundamental.learning_heading||defaults.fundamental.learningHeading,outcomesHeading:fundamental.outcomes_heading||defaults.fundamental.outcomesHeading,
      contentHeading:fundamental.content_heading||defaults.fundamental.contentHeading,requirementsHeading:fundamental.requirements_heading||defaults.fundamental.requirementsHeading,
      audienceHeading:fundamental.audience_heading||defaults.fundamental.audienceHeading,descriptionHeading:fundamental.description_heading||defaults.fundamental.descriptionHeading,
      relatedHeading:fundamental.related_heading||defaults.fundamental.relatedHeading,price:0,oldPrice:0,published:fundamental.is_published!==false
    }:{...defaults.fundamental,published:true})},

    advanced:{...defaults.advanced,...(adv?{
      dbId:adv.id||'',title:'Advanced Forex Course',
      short:adv.short_description||adv.description||defaults.advanced.short,
      description:adv.description||defaults.advanced.description,
      descriptionExtra:adv.description_extra||defaults.advanced.descriptionExtra,
      included:arrayValue(adv.included_items,defaults.advanced.included),
      contentNote:adv.content_note||defaults.advanced.contentNote,secureNote:adv.secure_note||defaults.advanced.secureNote,
      level:adv.level||defaults.advanced.level,badge:adv.course_badge||defaults.advanced.badge,
      thumbnail:resolveThumbnail('advanced',adv.thumbnail),videoUrl:'',
      requirements:arrayValue(adv.requirements,defaults.advanced.requirements),
      audience:arrayValue(adv.audience,defaults.advanced.audience),
      learn:arrayValue(adv.learning_outcomes,defaults.advanced.learn),
      achievement:arrayValue(adv.achievement_outcomes,defaults.advanced.achievement),
      modules:canonicalModules('advanced',adv.modules_json),
      accessLabel:adv.access_label||'PROFESSIONAL COURSE ACCESS',buyNote:adv.buy_note||'One-time course payment • Secure verification',
      actionButtonText:adv.action_button_text||'',mentorName:adv.mentor_name||'Sajid Khan Ghori',mentorTitle:adv.mentor_title||'Asia Top Instructor',
      learningHeading:adv.learning_heading||defaults.advanced.learningHeading,outcomesHeading:adv.outcomes_heading||defaults.advanced.outcomesHeading,
      contentHeading:adv.content_heading||defaults.advanced.contentHeading,requirementsHeading:adv.requirements_heading||defaults.advanced.requirementsHeading,
      audienceHeading:adv.audience_heading||defaults.advanced.audienceHeading,descriptionHeading:adv.description_heading||defaults.advanced.descriptionHeading,
      relatedHeading:adv.related_heading||defaults.advanced.relatedHeading,
      price:numberValue(adv.price,150),oldPrice:numberValue(adv.old_price,defaults.advanced.oldPrice),published:adv.is_published!==false
    }:{published:true,videoUrl:'',thumbnail:systemThumbnail('advanced'),price:150,oldPrice:250,modules:canonicalModules('advanced',defaults.advanced.modules)})}
  };

  // Stable keys for real custom courses. Reserved-key collisions caused by the
  // previous Add Course bug are converted to a safe display/catalog key.
  const used=new Set(['basic','fundamental','advanced']);
  customRows.forEach(row=>{
    let k=norm(row.course_key);
    if(k&&k!=='basic'&&k!=='advanced'&&k!=='fundamental')used.add(k);
  });

  const catalogRegistry={};
  customRows.forEach(row=>{
    let key=norm(row.course_key);
    if(!key||key==='basic'||key==='advanced'||key==='fundamental'){
      key=slug(row.title);
      if(key==='basic'||key==='advanced'||key==='fundamental')key=key+'-course';
      if(used.has(key))key=key+'-'+String(row.id||'').replace(/[^a-z0-9]/gi,'').slice(0,6).toLowerCase();
    }
    used.add(key);
    const paid=row.is_premium===true||numberValue(row.price,0)>0;
    const modules=genericModules(row.modules_json);
    const isAdvanceFundamental=['advance-fundamental','advanced-fundamental'].includes(key);
    const afLearn=['Central Banks & Interest Rates','CPI, PCE & Inflation','NFP & Labour Market','GDP, PMI & Retail Sales','Bonds, Yields, DXY & Gold','Fundamental Bias & Market Sentiment'];
    const afOutcomes=['Read Economic Data','Understand Market Drivers','Build Trading Bias','Analyze Major Events','Connect Fundamentals with Price','Improve Trade Decisions'];
    const afRequirements=['Basic Forex knowledge is recommended.','Access to an economic calendar and charting platform.','Commitment to live-class learning and responsible risk management.'];
    const afAudience=['Traders who want to understand what moves currencies and Gold.','Technical traders who want stronger fundamental context.','Students building a structured daily and weekly market bias.'];
    courseData[key]={
      key,dbId:row.id||'',displayOrder:isAdvanceFundamental?2:(Number.isFinite(Number(row.display_order))?Number(row.display_order):99),title:String(row.title||'Untitled Course'),
      price:paid?numberValue(row.price,isAdvanceFundamental?150:0):0,oldPrice:paid?numberValue(row.old_price,isAdvanceFundamental?250:0):0,type:paid?'paid':'free',
      level:String(row.level||(isAdvanceFundamental?'Advanced':'All Levels')),badge:String(row.course_badge||(isAdvanceFundamental?'ADVANCE FUNDAMENTAL':(paid?'PROFESSIONAL COURSE':'FOREX COURSE'))),
      thumbnail:isAdvanceFundamental?'assets/courses/advance-fundamental-thumbnail.png':String(row.thumbnail||''),short:String(row.short_description||row.description||(isAdvanceFundamental?'Master the true drivers of currency and Gold movements through live advanced fundamental analysis.':'')),
      description:String(row.description||row.short_description||(isAdvanceFundamental?'Learn how central banks, inflation, labour data, yields, the Dollar and risk sentiment shape Forex and Gold markets.':'')),
      descriptionExtra:String(row.description_extra||''),
      included:arrayValue(row.included_items,isAdvanceFundamental?['Live classes','Advanced fundamental analysis','Real-market insights','Account-linked course access']:(modules.length?[`${modules.length} structured modules`]:['Structured learning program'])),
      contentNote:String(row.content_note||(isAdvanceFundamental?'Curriculum details will be announced soon.':'Learn module by module')),
      secureNote:String(row.secure_note||'Secure account-linked enrollment'),
      requirements:arrayValue(row.requirements,isAdvanceFundamental?afRequirements:[]),audience:arrayValue(row.audience,isAdvanceFundamental?afAudience:[]),
      modules,learn:arrayValue(row.learning_outcomes,isAdvanceFundamental?afLearn:[]),achievement:arrayValue(row.achievement_outcomes,isAdvanceFundamental?afOutcomes:[]),
      accessLabel:String(row.access_label||(isAdvanceFundamental?'STARTING SOON':(paid?'PROFESSIONAL COURSE ACCESS':'COURSE ACCESS'))),
      buyNote:String(row.buy_note||(isAdvanceFundamental?'Limited-seat offer. Live classes only.':(paid?'One-time course payment • Secure verification':'Free course enrollment'))),
      actionButtonText:String(row.action_button_text||(isAdvanceFundamental?'Enroll Now':'')),
      mentorImage:isAdvanceFundamental?'ghulam-abbas.png':String(row.mentor_image||'sajid-ghori.webp'),
      mentorName:isAdvanceFundamental?'Sir Malik Ghulam Abbas':String(row.mentor_name||'Sajid Khan Ghori'),mentorTitle:isAdvanceFundamental?'Fundamental Trading Instructor':String(row.mentor_title||'Asia Top Instructor'),
      learningHeading:String(row.learning_heading||"What you'll learn"),outcomesHeading:String(row.outcomes_heading||'Course Outcomes'),
      contentHeading:String(row.content_heading||'Course content'),requirementsHeading:String(row.requirements_heading||'Requirements'),
      audienceHeading:String(row.audience_heading||'Who this course is for'),descriptionHeading:String(row.description_heading||'Description'),
      relatedHeading:String(row.related_heading||'Other PipSePaisa Courses'),published:row.is_published!==false,
      hideModuleCounts:isAdvanceFundamental||key==='vsa',hideContentRoadmap:(isAdvanceFundamental||key==='vsa')&&modules.length===0
    };
    catalogRegistry[key]={...row,course_key:key,_db_course_key:String(row.course_key||'')};
  });
  window.__pspCourseCatalogByKey=catalogRegistry;

  const keys=Object.keys(courseData);
  await reconcileMyInfinity();
  const enrollments=await Promise.all(keys.map(k=>getEnrollment(k)));
  enrollmentState={};
  enrollmentRows={};
  keys.forEach((k,i)=>{enrollmentRows[k]=enrollments[i]||null;enrollmentState[k]=normalize(enrollments[i],k);});

  await loadCourseClasses();
}

let courseDataLoadPromise=null;
let courseDataLoadedAt=0;
async function loadCourseData(force=false){
  const now=Date.now();
  if(!force&&courseDataLoadedAt&&(now-courseDataLoadedAt)<15000)return;
  if(courseDataLoadPromise)return courseDataLoadPromise;
  courseDataLoadPromise=(async()=>{
    await loadCourseDataFresh();
    courseDataLoadedAt=Date.now();
  })();
  try{return await courseDataLoadPromise;}
  finally{courseDataLoadPromise=null;}
}

async function loadEnrollmentStatesOnly(courseKey){
  const displayKey=displayKeyForEnrollment(courseKey);const keys=displayKey&&courseData[displayKey]?[displayKey]:Object.keys(courseData);
  await reconcileMyInfinity();
  const rows=await Promise.all(keys.map(key=>getEnrollment(key)));
  keys.forEach((key,index)=>{enrollmentRows[key]=rows[index]||null;enrollmentState[key]=normalize(rows[index],key);});
}
function paymentReasonForCourse(key){
  const row=enrollmentRows[key]||{};
  return String(row.provider_rejection_reason||row.provider_last_error||row.rejection_reason||'').trim();
}
function statusLabel(key){
  const s=enrollmentState[key];
  if(s==='approved')return {text:(key==='basic'||key==='fundamental')?'Enrolled':'Course Unlocked',cls:'approved'};
  if(s==='processing')return {text:'Bank Payment Processing',cls:'pending'};
  if(s==='expired')return {text:'Payment Expired',cls:'rejected'};
  if(s==='pending')return {text:'Payment Pending',cls:'pending'};
  if(s==='rejected')return {text:'Payment Rejected',cls:'rejected'};
  if(s==='revoked')return {text:'Access Revoked',cls:'rejected'};
  return {text:(key==='basic'||key==='fundamental')?'Free Enrollment':'Payment Required',cls:'locked'};
}
function courseCardLearningMeta(c){
  if(c.key==='vsa')return 'Syllabus Coming Soon';
  if(c.hideModuleCounts)return 'Live Classes';
  return c.modules.length?`${c.modules.length} Modules`:'Structured Learning';
}
function courseCardActionLabel(c,state){
  if(state==='approved')return 'Continue Learning →';
  if(state==='processing')return 'Continue Payment →';
  if(state==='expired'||state==='rejected')return 'Retry Payment →';
  if(state==='pending')return 'View Payment Status →';
  if(state==='revoked')return 'Review Access →';
  return c.type==='free'?'Join Free →':'Enroll Now →';
}
function courseCardTypeLabel(c){
  return c.type==='free'?'FREE COURSE':'PAID COURSE';
}
function tileMarkup(c){
  const state=enrollmentState[c.key]||'not_enrolled';
  const st=statusLabel(c.key);
  const action=courseCardActionLabel(c,state);
  return `<article class="psp-course-tile ${c.type==='paid'?'paid':''} state-${esc(state)}" data-course="${esc(c.key)}" tabindex="0" role="button" aria-label="Open ${esc(c.title)} details">
    <div class="psp-course-thumb">
      <img class="psp-course-thumb-main" ${thumbAttrs(c,`${c.title} thumbnail`)}>
      <div class="psp-course-thumb-overlay">
        <span class="psp-course-type-badge ${c.type}">${courseCardTypeLabel(c)}</span>
        <span class="psp-course-thumb-status ${st.cls}">${esc(st.text)}</span>
      </div>
    </div>
    <div class="psp-course-tile-body">
      <div class="psp-course-tile-top">
        <div class="psp-course-card-title-wrap">
          <h3>${esc(c.title)}${c.batchLabel?` <span class="psp-course-batch-badge">${esc(c.batchLabel)}</span>`:''}</h3>
          <div class="psp-course-mentor-mini">With <strong>${esc(c.mentorName||'PipSePaisa Mentor')}</strong></div>
        </div>
        <div class="psp-course-price">${c.price?('$'+c.price):'Free'}</div>
      </div>
      <p>${esc(c.short)}</p>
      <div class="psp-course-meta"><span>${esc(courseCardLearningMeta(c))}</span><span>${esc(c.level)}</span><span>${c.type==='free'?'Free Access':'Premium Access'}</span></div>
      <div class="psp-course-tile-footer">
        <button class="psp-course-open-btn" type="button">${esc(action)}</button>
        <span class="psp-course-details-link">View details <b>↗</b></span>
      </div>
    </div>
  </article>`;
}
function ensureShell(){
  const page=document.getElementById('page-mycourses');if(!page)return null;
  if(!document.getElementById('pspCourseV188Style')){const s=document.createElement('style');s.id='pspCourseV188Style';s.textContent='.psp-course-batch-badge{display:inline-flex;vertical-align:middle;margin-left:6px;padding:4px 8px;border:1px solid rgba(251,146,1,.42);border-radius:999px;background:rgba(251,146,1,.10);color:#d97706;font-size:10px;font-weight:900;white-space:nowrap}.psp-course-detail-title .psp-course-batch-badge{font-size:12px;transform:translateY(-3px)}.psp-course-status-stack{display:flex;flex-direction:column;align-items:flex-start;gap:5px;min-width:0}.psp-course-reject-reason{display:block;max-width:280px;color:#c2410c;font-size:10px;font-weight:800;line-height:1.25;white-space:normal;overflow-wrap:anywhere}';document.head.appendChild(s);}
  if(!page.querySelector('.psp-course-marketplace-v3')){
    page.innerHTML=`<div class="psp-course-marketplace-v3">
      <section class="psp-course-marketplace">
        <div class="psp-course-market-head">
          <div><span class="psp-course-page-kicker">YOUR LEARNING HUB</span><h2>My Courses</h2><p>Continue learning, manage payments and explore PipSePaisa courses from one place.</p></div>
          <span class="psp-course-market-count" id="pspCourseActiveCount">0 Courses</span>
        </div>

        <div class="psp-course-summary-grid" aria-label="Course summary">
          <button class="psp-course-summary-card is-active" type="button" data-summary-filter="all"><span class="psp-summary-icon">▦</span><span><small>Total Courses</small><strong id="pspCourseTotalCount">0</strong></span></button>
          <button class="psp-course-summary-card" type="button" data-summary-filter="learning"><span class="psp-summary-icon">▶</span><span><small>My Learning</small><strong id="pspCourseLearningCount">0</strong></span></button>
          <button class="psp-course-summary-card" type="button" data-summary-filter="free"><span class="psp-summary-icon">✓</span><span><small>Free Courses</small><strong id="pspCourseFreeCount">0</strong></span></button>
          <button class="psp-course-summary-card" type="button" data-summary-filter="paid"><span class="psp-summary-icon">◆</span><span><small>Paid Courses</small><strong id="pspCoursePaidCount">0</strong></span></button>
        </div>

        <div class="psp-course-controlbar">
          <div class="psp-course-filters" role="tablist" aria-label="Course filters">
            <button class="active" type="button" data-course-filter="all">All</button>
            <button type="button" data-course-filter="learning">My Learning</button>
            <button type="button" data-course-filter="free">Free</button>
            <button type="button" data-course-filter="paid">Paid</button>
            <button type="button" data-course-filter="pending">Payment Pending</button>
          </div>
          <div class="psp-course-tools">
            <label class="psp-course-search"><span>⌕</span><input id="pspCourseSearch" type="search" placeholder="Search courses..." autocomplete="off"></label>
            <select id="pspCourseSort" aria-label="Sort courses">
              <option value="recommended">Recommended</option>
              <option value="price-low">Price: Low to High</option>
              <option value="price-high">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div class="psp-course-section-group" id="pspCourseAllSection">
          <div class="psp-course-section-title"><div><span>COURSE LIBRARY</span><h3 id="pspCourseSectionHeading">All Courses</h3></div><small id="pspCourseSectionLabel"></small></div>
          <div class="psp-course-card-grid" id="pspCourseCardGrid"></div>
        </div>

        <div class="psp-course-empty-state" id="pspCourseEmptyState" hidden>
          <span>⌕</span><strong>No courses found</strong><p>Try another search or filter.</p>
        </div>
      </section>
      <section class="psp-course-detail" id="pspCourseDetail"></section>
    </div>`;
  }
  return page;
}
// Both Fundamental courses are hidden from discovery. Existing approved
// students retain My Learning; existing paid payment attempts remain in Payment Pending.
function retiredCourse(c){return ['fundamental','advance-fundamental','advanced-fundamental'].includes(c?.key);}
function retiredPaidPayment(c){return retiredCourse(c)&&c.type==='paid'&&['processing','pending','expired','rejected'].includes(enrollmentState[c.key]);}
function courseDiscoverable(c){return !!c&&c.published!==false&&!retiredCourse(c);}
function courseDetailAccessible(c){return !!c&&(!retiredCourse(c)||enrollmentState[c.key]==='approved'||retiredPaidPayment(c));}
function marketplaceCourses(filter){
  return Object.values(courseData).filter(c=>filter==='learning'
    ? c.published!==false&&enrollmentState[c.key]==='approved'
    : courseDiscoverable(c)||(filter==='pending'&&retiredPaidPayment(c)));
}
function marketplaceFilterMatch(c){
  if(retiredCourse(c))return (marketplaceFilter==='learning'&&enrollmentState[c.key]==='approved')||(marketplaceFilter==='pending'&&retiredPaidPayment(c));
  const state=enrollmentState[c.key]||'not_enrolled';
  if(marketplaceFilter==='learning')return state==='approved';
  if(marketplaceFilter==='free')return c.type==='free';
  if(marketplaceFilter==='paid')return c.type==='paid';
  if(marketplaceFilter==='pending')return ['processing','pending','expired','rejected'].includes(state);
  return true;
}
function marketplaceSearchMatch(c){
  const q=String(marketplaceSearch||'').trim().toLowerCase();
  if(!q)return true;
  return [c.title,c.short,c.mentorName,c.level,c.batchLabel].some(v=>String(v||'').toLowerCase().includes(q));
}
function marketplaceSortRows(rows){
  const list=[...rows];
  if(marketplaceSort==='price-low')return list.sort((a,b)=>Number(a.price||0)-Number(b.price||0)||Number(a.displayOrder??99)-Number(b.displayOrder??99));
  if(marketplaceSort==='price-high')return list.sort((a,b)=>Number(b.price||0)-Number(a.price||0)||Number(a.displayOrder??99)-Number(b.displayOrder??99));
  return list.sort((a,b)=>{
    const sa=enrollmentState[a.key]==='approved'?0:1,sb=enrollmentState[b.key]==='approved'?0:1;
    return sa-sb||Number(a.displayOrder??99)-Number(b.displayOrder??99);
  });
}
function syncMarketplaceControls(page){
  page.querySelectorAll('[data-course-filter]').forEach(btn=>btn.classList.toggle('active',btn.dataset.courseFilter===marketplaceFilter));
  page.querySelectorAll('[data-summary-filter]').forEach(btn=>btn.classList.toggle('is-active',btn.dataset.summaryFilter===marketplaceFilter));
}
function bindMarketplaceCards(container){
  container?.querySelectorAll('.psp-course-tile').forEach(card=>{
    const open=()=>window.openCourseDetail(card.dataset.course);
    card.addEventListener('click',open);
    card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
    card.querySelectorAll('button,.psp-course-details-link').forEach(btn=>btn.addEventListener('click',e=>{e.stopPropagation();open();}));
  });
}
function renderMarketplace(){
  const page=ensureShell();if(!page)return;
  const grid=page.querySelector('#pspCourseCardGrid');
  if(!grid)return;

  const all=marketplaceCourses('all');
  const learningAll=marketplaceCourses('learning');
  const freeCount=all.filter(c=>c.type==='free').length;
  const paidCount=all.filter(c=>c.type==='paid').length;

  const count=page.querySelector('#pspCourseActiveCount');
  if(count)count.textContent=`${all.length} Active Course${all.length===1?'':'s'}`;
  const totalEl=page.querySelector('#pspCourseTotalCount');if(totalEl)totalEl.textContent=String(all.length);
  const learningEl=page.querySelector('#pspCourseLearningCount');if(learningEl)learningEl.textContent=String(learningAll.length);
  const freeEl=page.querySelector('#pspCourseFreeCount');if(freeEl)freeEl.textContent=String(freeCount);
  const paidEl=page.querySelector('#pspCoursePaidCount');if(paidEl)paidEl.textContent=String(paidCount);

  const filtered=marketplaceSortRows(marketplaceCourses(marketplaceFilter).filter(marketplaceFilterMatch).filter(marketplaceSearchMatch));
  grid.innerHTML=filtered.map(tileMarkup).join('');
  bindMarketplaceCards(grid);

  const heading=page.querySelector('#pspCourseSectionHeading');
  const label=page.querySelector('#pspCourseSectionLabel');
  const titleMap={
    all:'All Courses',
    learning:'My Learning',
    free:'Free Courses',
    paid:'Paid Courses',
    pending:'Payment Pending'
  };
  if(heading)heading.textContent=titleMap[marketplaceFilter]||'All Courses';
  if(label)label.textContent=filtered.length?`${filtered.length} course${filtered.length===1?'':'s'}`:'';

  const empty=page.querySelector('#pspCourseEmptyState');
  if(empty)empty.hidden=filtered.length>0;
  syncMarketplaceControls(page);

  page.querySelectorAll('[data-course-filter]').forEach(btn=>{
    if(btn.dataset.bound==='1')return;btn.dataset.bound='1';
    btn.addEventListener('click',()=>{marketplaceFilter=btn.dataset.courseFilter||'all';renderMarketplace();});
  });
  page.querySelectorAll('[data-summary-filter]').forEach(btn=>{
    if(btn.dataset.bound==='1')return;btn.dataset.bound='1';
    btn.addEventListener('click',()=>{marketplaceFilter=btn.dataset.summaryFilter||'all';renderMarketplace();});
  });
  const search=page.querySelector('#pspCourseSearch');
  if(search&&search.dataset.bound!=='1'){
    search.dataset.bound='1';search.value=marketplaceSearch;
    search.addEventListener('input',()=>{marketplaceSearch=search.value||'';renderMarketplace();});
  }else if(search&&search.value!==marketplaceSearch){search.value=marketplaceSearch;}
  const sort=page.querySelector('#pspCourseSort');
  if(sort&&sort.dataset.bound!=='1'){
    sort.dataset.bound='1';sort.value=marketplaceSort;
    sort.addEventListener('change',()=>{marketplaceSort=sort.value||'recommended';renderMarketplace();});
  }else if(sort&&sort.value!==marketplaceSort){sort.value=marketplaceSort;}
}
function buyPanel(c,state){
  const approved=state==='approved',processing=state==='processing',expired=state==='expired',pending=state==='pending',rejected=state==='rejected',revoked=state==='revoked';
  let status='',button='',disabled='';
  if(c.type==='free'){
    status=approved?'<div class="psp-course-buy-status approved">You are already enrolled in this course.</div>':'<div class="psp-course-buy-status">Free enrollment — no payment required.</div>';
    button=approved?'Already Enrolled — Open Modules':'Enroll Now — 100% Free';
  }else if(approved){
    status='<div class="psp-course-buy-status approved">Payment approved — course access is unlocked.</div>';
    button='Open Advanced Course';
  }else if(processing){
    status='<div class="psp-course-buy-status pending"><b>🏦 Bank Payment Processing</b><span>Infinity will update this automatically. No Admin approval is required.</span></div>';
    button='Open / Continue Bank Payment';
  }else if(expired){
    status='<div class="psp-course-buy-status rejected"><b>Payment Expired</b><span>The 20-minute bank-payment window ended. Start a new Local Bank Transfer.</span></div>';
    button='Try Local Bank Again';
  }else if(pending){
    status='<div class="psp-course-buy-status">Manual payment verification is pending.</div>';
    button='Waiting for Verification';
    disabled='disabled';
  }else if(rejected||revoked){
    status=`<div class="psp-course-buy-status rejected"><b>${revoked?'Access Revoked':'Payment Rejected'}</b><span>${revoked?'Access was revoked.':(paymentReasonForCourse(c.key)?`Reason: ${esc(paymentReasonForCourse(c.key))}`:'The payment provider could not verify the payment.')}</span></div>`;
    button='Resubmit Payment — $'+c.price;
  }else{
    status='<div class="psp-course-buy-status">Choose Local Bank for automatic Infinity verification, or USDT for manual proof review.</div>';
    button='Enroll & Pay — $'+c.price;
  }
  if(c.actionButtonText&&!approved&&!pending&&!processing&&!expired)button=c.actionButtonText;
  return `<aside class="psp-course-buy-card">
    <div class="psp-course-buy-thumb"><img ${thumbAttrs(c,`${c.title} thumbnail`)}></div>
    <div class="psp-course-buy-body">
      <span class="psp-course-access-label">${esc(c.accessLabel||(c.type==='free'?'FREE COURSE ACCESS':'PROFESSIONAL COURSE ACCESS'))}</span>
      <div class="psp-course-price-line"><span class="psp-course-buy-price">${c.price?('$'+c.price):'100% Free'}</span>${c.oldPrice?`<span class="psp-course-buy-old">$${c.oldPrice}</span>`:''}</div>
      <div class="psp-course-buy-note">${esc(c.buyNote||(c.type==='free'?'Complete the enrollment form and begin learning.':'One-time course payment • Manual verification'))}</div>
      ${status}
      <div class="psp-course-buy-list">${(c.included||[]).map(item=>`<div><b>✓</b>${esc(item)}</div>`).join('')}</div>
      <button class="psp-course-buy-btn" id="pspCourseActionButton" type="button" ${disabled}>${esc(button)}</button>
      <div class="psp-course-secure-line">🔒 ${esc(c.secureNote||'Secure enrollment • Account-linked access')}</div>
    </div>
  </aside>`;
}
function stickyAccessPanel(c,state){
  const approved=state==='approved',processing=state==='processing',expired=state==='expired',pending=state==='pending',rejected=state==='rejected',revoked=state==='revoked';
  let status='',button='',disabled='',eyebrow='',helper='',steps='';
  if(c.type==='free'){
    eyebrow=approved?'ALREADY ENROLLED':'INSTANT COURSE ACCESS';
    helper=approved?'Your enrollment is active. Open the modules or use the live-class box below.':'Confirm your profile details once and start learning immediately.';
    status=approved
      ?'<div class="psp-course-buy-status approved"><b>✓ Already Enrolled</b><span>Your free course access is active.</span></div>'
      :'<div class="psp-course-buy-status"><b>100% Free Enrollment</b><span>No payment or admin approval required.</span></div>';
    button=approved?'Already Enrolled — Open Modules':'Enroll Now';
    steps='<div class="psp-access-steps"><span class="done">1</span><b>Profile</b><i></i><span class="'+(approved?'done':'')+'">2</span><b>Access</b></div>';
  }else if(approved){
    eyebrow='PREMIUM ACCESS ACTIVE';
    helper='Your payment has been approved and all advanced modules are unlocked.';
    status='<div class="psp-course-buy-status approved"><b>✓ Payment Approved</b><span>Premium course access is active.</span></div>';
    button='Open Advanced Course';
    steps='<div class="psp-access-steps"><span class="done">1</span><b>Enroll</b><i></i><span class="done">2</span><b>Pay</b><i></i><span class="done">3</span><b>Unlock</b></div>';
  }else if(processing){
    eyebrow='BANK PAYMENT PROCESSING';
    helper='Infinity is verifying this Local Bank payment automatically. No Admin approval is required.';
    status='<div class="psp-course-buy-status pending"><b>🏦 Automatic Verification</b><span>Success unlocks the course immediately; rejected payments are closed automatically.</span></div>';
    button='Open / Continue Bank Payment';
    steps='<div class="psp-access-steps"><span class="done">1</span><b>Enroll</b><i></i><span class="done">2</span><b>Pay</b><i></i><span>3</span><b>Auto Unlock</b></div>';
  }else if(expired){
    eyebrow='PAYMENT WINDOW EXPIRED';
    helper='The 20-minute Infinity payment window ended. No Admin action is needed — simply start a new Local Bank Transfer.';
    status='<div class="psp-course-buy-status rejected"><b>⏱ Payment Expired</b><span>You can retry immediately.</span></div>';
    button='Try Local Bank Again';
    steps='<div class="psp-access-steps"><span class="done">1</span><b>Enroll</b><i></i><span>2</span><b>Retry Pay</b><i></i><span>3</span><b>Auto Unlock</b></div>';
  }else if(pending){
    eyebrow='PAYMENT UNDER REVIEW';
    helper='Your manual payment proof has been submitted. This manual-payment method requires verification.';
    status='<div class="psp-course-buy-status pending"><b>⏳ Manual Verification Pending</b><span>Please wait while your payment proof is verified.</span></div>';
    button='Waiting for Verification';disabled='disabled';
    steps='<div class="psp-access-steps"><span class="done">1</span><b>Enroll</b><i></i><span class="done">2</span><b>Pay</b><i></i><span>3</span><b>Unlock</b></div>';
  }else if(rejected||revoked){
    eyebrow='ACTION REQUIRED';
    helper=revoked?'Your previous access was revoked. Review the details before continuing.':'Infinity rejected the previous Local Bank payment. You can start a new payment immediately.';
    status=`<div class="psp-course-buy-status rejected"><b>${revoked?'Access Revoked':'Payment Rejected'}</b><span>${revoked?'Review the access status and contact support if needed.':(paymentReasonForCourse(c.key)?`Reason: ${esc(paymentReasonForCourse(c.key))}`:'The payment provider could not verify the payment.')}</span></div>`;
    button='Resubmit Payment';
    steps='<div class="psp-access-steps"><span class="done">1</span><b>Enroll</b><i></i><span>2</span><b>Repay</b><i></i><span>3</span><b>Unlock</b></div>';
  }else{
    eyebrow='PROFESSIONAL COURSE ACCESS';
    helper='Choose your payment method. Local Bank is verified automatically by Infinity; USDT proof uses manual review.';
    status='<div class="psp-course-buy-status"><b>🔒 Course Locked</b><span>Complete payment to unlock course access.</span></div>';
    button='Enroll & Pay — $'+c.price;
    steps='<div class="psp-access-steps"><span>1</span><b>Enroll</b><i></i><span>2</span><b>Pay</b><i></i><span>3</span><b>Unlock</b></div>';
  }
  if(c.actionButtonText&&!approved&&!pending&&!processing&&!expired)button=c.actionButtonText;
  return `<div class="psp-course-side-card psp-course-side-card-premium ${c.type} ${state}">
    <div class="psp-course-side-preview">
      <img class="psp-course-side-preview-main" ${thumbAttrs(c,`${c.title} preview`)}>
    </div>
    <div class="psp-course-side-body">
      <div class="psp-side-eyebrow">${eyebrow}</div>
      <div class="psp-course-side-head ${c.type==='paid'?'psp-paid-price-highlight':''}"><strong>${c.price?('$'+c.price):'100% Free'}</strong>${c.oldPrice?`<small>$${c.oldPrice}</small><em>Save $${c.oldPrice-c.price}</em>`:''}</div>
      <p class="psp-side-helper">${helper}</p>
      ${steps}${status}
      <div class="psp-course-side-list">${(c.included||[]).map(item=>`<div><span>✓</span>${esc(item)}</div>`).join('')}</div>
      <button class="psp-course-buy-btn" id="pspCourseSideActionButton" type="button" onclick="return window.pspCoursePrimaryAction(event)" ${disabled}>${esc(button)}</button>
      <div class="psp-course-secure-line">🔒 ${esc(c.secureNote||'Secure account-linked access')}</div>
    </div>
  </div>`;
}
function classAccessPanel(c,state){
  if(state!=='approved'||!FREE_WEBINAR_SCHEDULES[c.key]||!FREE_WEBINAR_SCHEDULES[c.key].length||c.zoomEnabled===false)return '';
  const rows=FREE_WEBINAR_SCHEDULES[c.key];
  const upcoming=rows.filter(row=>!classIsCompleted(row)).length;
  const completed=rows.length-upcoming;
  return `<section class="psp-live-class-card" id="pspLiveClassCard" aria-label="${esc(c.title)} live webinars">
    <div class="psp-live-class-head"><div><span>FREE LIVE WEBINAR ACCESS</span><h3>Your ${rows.length} Sessions</h3></div><b>${upcoming} Upcoming${completed?` • ${completed} Completed`:''}</b></div>
    <p>Your enrollment is active. Each session opens its official Zoom webinar registration page.</p>
    <div class="psp-live-class-list">${rows.map((row,index)=>{
      const done=classIsCompleted(row);
      const title=row.title||c.modules?.[index]?.title||`Session ${index+1}`;
      const subtitle=row.subtitle||c.modules?.[index]?.summary||'';
      const panel=done
        ?'<span class="psp-class-completed-note">✓ This session has been completed.</span>'
        :`<a href="${esc(row.join_url)}" target="_blank" rel="noopener">Join Webinar →</a><span>Webinar ID: ${esc(row.webinar_id)}</span>`;
      return `<div class="psp-live-class-row ${done?'completed':'has-link'}"><button type="button" class="psp-live-class-toggle"><span><i>${String(index+1).padStart(2,'0')}</i><span class="psp-live-class-title-wrap"><strong>${esc(title)}</strong>${subtitle?`<small>${esc(subtitle)}</small>`:''}<em>📅 ${esc(classScheduleText(row))}</em></span></span><span class="psp-live-class-state">${done?'✓ COMPLETED':'Zoom Ready'}${done?'':'⌄'}</span></button><div class="psp-live-class-panel">${panel}</div></div>`;
    }).join('')}</div>
  </section>`;
}

function moduleRows(c,unlocked){
  if(c.type==='paid'&&!unlocked){return `<div class="psp-course-locked-roadmap"><div class="psp-course-locked-intro"><div class="lock">🔒</div><div><h4>Advanced Modules Locked</h4><p>Module details unlock after successful payment verification. You can still preview the complete learning roadmap below.</p></div></div>${c.modules.map((m,i)=>`<div class="psp-module-row locked"><div class="psp-module-toggle"><span><strong>${String(i+1).padStart(2,'0')}. ${esc(m.title)}</strong></span><span class="psp-locked-label">🔒 Locked</span></div></div>`).join('')}</div>`;}
  return `<div class="psp-module-list">${c.modules.map((m,i)=>{
    const schedule=FREE_WEBINAR_SCHEDULES[c.key]?(freeScheduleRow(c.key,i+1)||{scheduled_at:m.scheduled_at,title:m.title,subtitle:m.summary}):null;
    const completed=schedule?classIsCompleted(schedule):false;
    const hasSchedule=!!(schedule&&schedule.scheduled_at);
    const scheduleLine=hasSchedule?`<small class="psp-module-schedule">📅 ${esc(classScheduleText(schedule))}</small>`:'';
    const stateBadge=hasSchedule&&completed?'<span class="psp-module-completed">✓ COMPLETED</span>':'';
    return `<div class="psp-module-row ${completed?'completed':''}"><button class="psp-module-toggle" type="button"><span><strong>${String(i+1).padStart(2,'0')}. ${esc(m.title)}</strong>${m.summary?`<small class="psp-module-subtitle">${esc(m.summary)}</small>`:''}</span><span class="psp-module-right">${stateBadge}${scheduleLine}<small>${esc(m.duration)}</small><span class="psp-module-arrow">⌄</span></span></button><div class="psp-module-panel"><div>${esc(m.summary)}</div>${hasSchedule?`<div class="psp-module-live-datetime"><b>Live Class</b><span>📅 ${esc(classScheduleText(schedule))}</span>${completed?'<em>Completed</em>':'<em>Upcoming</em>'}</div>`:''}<div class="psp-module-points">${m.points.map(p=>`<span><b style="color:#d97706">✓</b>${esc(p)}</span>`).join('')}</div></div></div>`;
  }).join('')}</div>`;
}
function detailMarkup(c){
  const state=enrollmentState[c.key];const unlocked=c.type==='free'||state==='approved';
  const others=Object.values(courseData).filter(x=>x.key!==c.key&&courseDiscoverable(x)).sort((a,b)=>Number(a.displayOrder??99)-Number(b.displayOrder??99)).slice(0,2);
  const totalMinutes=c.modules.reduce((sum,m)=>sum+(parseInt(m.duration,10)||0),0);
  const totalHours=c.key==='basic'?7.5:(totalMinutes>0?Math.max(1,Math.round((totalMinutes/60)*10)/10):0);
  const totalTimeLabel=totalHours?`${totalHours}+ hrs`:(c.modules.length?`${c.modules.length} Sessions`:'');
  const noCounts=!!c.hideModuleCounts;
  const badgeMarkup=noCounts
    ?`<span>Live Classes</span><span>${esc(c.level)} Level</span><span>Practical Learning</span><span>Professional Program</span>`
    :`<span>${c.modules.length} Modules</span><span>${esc(c.level)} Level</span><span>Practical Learning</span><span>${c.type==='free'?'100% Free':'Professional Program'}</span>`;
  const valueMarkup=noCounts
    ?`<div><strong>Live</strong><span>Classes</span></div><div><strong>Starting Soon</strong><span>Enrollment Open</span></div><div><strong>Practical</strong><span>Market-Focused Lessons</span></div><div><strong>Account</strong><span>Progress Tracking</span></div>`
    :`<div><strong>${c.modules.length}</strong><span>Structured Modules</span></div><div><strong>${totalTimeLabel}</strong><span>Guided Learning</span></div><div><strong>Practical</strong><span>Market-Focused Lessons</span></div><div><strong>Account</strong><span>Progress Tracking</span></div>`;
  const firstMentorChip=noCounts
    ?`<div class="psp-course-floating-chip chip-one"><b>LIVE</b><span>Advanced<br>Learning</span></div>`
    :`<div class="psp-course-floating-chip chip-one"><b>${c.modules.length}</b><span>Structured<br>Modules</span></div>`;
  const contentSection=c.hideContentRoadmap?'':`<section class="psp-course-section psp-course-content-card"><div class="psp-course-content-head"><div><div class="psp-section-kicker">STRUCTURED ROADMAP</div><h3 style="margin:0">${esc(c.contentHeading||'Course content')}</h3></div><small>${c.modules.length} modules • ${totalTimeLabel} • ${esc(c.contentNote||'One module opens at a time')}</small></div>${moduleRows(c,unlocked)}</section>`;
  return `<div class="psp-course-detail-shell psp-course-${c.key} psp-course-${c.type}">
    <div class="psp-course-detail-left">
      <div class="psp-course-detail-hero"><div class="psp-course-detail-hero-inner">
        <button class="psp-course-detail-back" type="button" onclick="backToCourseMarketplace()">← Back to Courses</button>
        <div class="psp-course-detail-hero-grid">
          <div class="psp-course-hero-copy">
            <div class="psp-course-breadcrumb">Forex Education › ${esc(c.level)} › ${esc(c.title)}</div>
            <h1 class="psp-course-detail-title">${esc(c.title)}${c.batchLabel?` <span class="psp-course-batch-badge">${esc(c.batchLabel)}</span>`:''}</h1>
            <p class="psp-course-detail-subtitle">${esc(c.short)}</p>
            <div class="psp-course-detail-badges">${badgeMarkup}</div>
            <div class="psp-course-hero-value-grid">${valueMarkup}</div>
          </div>
          <div class="psp-course-mentor-visual"><div class="psp-course-mentor-glow"></div><img src="${esc(c.mentorImage||'sajid-ghori.webp')}" alt="${esc((c.mentorName||'Sajid Khan Ghori')+' — '+(c.mentorTitle||'Instructor'))}" loading="lazy" decoding="async"><div class="psp-course-mentor-badge"><span>LEARN WITH</span><strong>${esc(c.mentorName||'Sajid Khan Ghori')}</strong><small>${esc(c.mentorTitle||'Asia Top Instructor')}</small></div>${firstMentorChip}<div class="psp-course-floating-chip chip-two"><b>✓</b><span>Practical<br>Learning</span></div></div>
        </div>
      </div></div>
      <main class="psp-course-main-column psp-course-detail-body">
        <div class="psp-course-overview-grid"><section class="psp-course-section psp-course-section-accent"><h3>${esc(c.learningHeading||"What you'll learn")}</h3><div class="psp-learn-grid">${c.learn.map(x=>`<div class="psp-learn-item"><span>✓</span><div>${esc(x)}</div></div>`).join('')}</div></section>
        <section class="psp-course-section psp-course-section-accent"><h3>${esc(c.outcomesHeading||'Course Outcomes')}</h3><div class="psp-includes-grid">${(c.achievement||[]).map(x=>`<div class="psp-includes-item"><b style="color:#d97706">✓</b> ${esc(x)}</div>`).join('')}</div></section></div>
        ${contentSection}
        <div class="psp-course-info-grid"><section class="psp-course-section"><div class="psp-section-kicker">BEFORE YOU START</div><h3>${esc(c.requirementsHeading||'Requirements')}</h3><div class="psp-course-copy"><ul>${c.requirements.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></section>
        <section class="psp-course-section"><div class="psp-section-kicker">BEST MATCH</div><h3>${esc(c.audienceHeading||'Who this course is for')}</h3><div class="psp-course-copy"><ul>${c.audience.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></section></div>
        <section class="psp-course-section psp-course-description-card"><div class="psp-section-kicker">ABOUT THIS PROGRAM</div><h3>${esc(c.descriptionHeading||'Description')}</h3><div class="psp-course-copy"><p>${esc(c.description)}</p>${c.descriptionExtra?`<p>${esc(c.descriptionExtra)}</p>`:''}</div></section>
        <section class="psp-course-section"><div class="psp-section-kicker">CONTINUE LEARNING</div><h3>${esc(c.relatedHeading||'Other PipSePaisa Courses')}</h3><div class="psp-related-grid">${others.map(other=>`<article class="psp-related-card" onclick="openCourseDetail('${other.key}')"><img ${thumbAttrs(other,other.title)}><div><h4>${esc(other.title)}</h4><p>${other.price?('$'+other.price):'100% Free'} • ${esc(courseCardLearningMeta(other))} • View details →</p></div></article>`).join('')}</div></section>
      </main>
    </div>
    <aside class="psp-course-detail-side psp-course-sticky-column">${stickyAccessPanel(c,state)}${classAccessPanel(c,state)}</aside>
  </div>`;
}
function bindDetail(){
  const buttons=[document.getElementById('pspCourseActionButton'),document.getElementById('pspCourseSideActionButton')];buttons.forEach(btn=>{if(btn&&!btn.disabled)btn.addEventListener('click',handleAction);});
  document.querySelectorAll('#pspCourseDetail .psp-module-toggle').forEach(button=>button.addEventListener('click',()=>{
    const row=button.closest('.psp-module-row');const list=row.closest('.psp-module-list');const was=row.classList.contains('open');
    list.querySelectorAll('.psp-module-row.open').forEach(r=>r.classList.remove('open'));
    if(!was)row.classList.add('open');
  }));
  bindClassPanel();
}
window.pspCoursePrimaryAction=function(event){if(event){event.preventDefault();event.stopPropagation();}handleAction();return false;};
function handleAction(){
  if(!currentCourse)return;
  const key=currentCourse.key,state=enrollmentState[key];
  if(!courseDetailAccessible(currentCourse)){window.backToCourseMarketplace();renderMarketplace();return;}
  if(state==='approved'){
    const section=document.querySelector('#pspCourseDetail .psp-course-content-card');
    const first=document.querySelector('#pspCourseDetail .psp-module-row');
    if(first)first.classList.add('open');
    (section||first)?.scrollIntoView({behavior:'smooth',block:'start'});
    return;
  }
  if(typeof window.openCourseEnrollment==='function'){window.openCourseEnrollment(enrollmentKeyFor(key));return;}
  console.error('Course enrollment modal is unavailable.');
  (window.pspAlert||window.alert)('Enrollment form could not open. Please refresh the page and try again.');
}


function refreshCourseAccessOnly(courseKey){
  const key=courseKey||currentCourse?.key;
  if(!key||!courseData[key])return;
  if(!currentCourse||currentCourse.key!==key){renderMarketplace();return;}
  const c=courseData[key],state=enrollmentState[key];
  if(!courseDetailAccessible(c)){window.backToCourseMarketplace();renderMarketplace();return;}
  const content=document.querySelector('#pspCourseDetail .psp-course-content-card');
  const oldRows=[...(content?.querySelectorAll('.psp-module-row')||[])];
  const openIndex=oldRows.findIndex(row=>row.classList.contains('open'));
  const oldList=content?.querySelector('.psp-module-list,.psp-course-locked-roadmap');
  if(oldList){
    const holder=document.createElement('div');
    holder.innerHTML=moduleRows(c,c.type==='free'||state==='approved');
    const next=holder.firstElementChild;
    if(next)oldList.replaceWith(next);
  }
  const side=document.querySelector('#pspCourseDetail .psp-course-sticky-column');
  if(side)side.innerHTML=stickyAccessPanel(c,state)+classAccessPanel(c,state);
  bindDetail();
  if(openIndex>=0){document.querySelectorAll('#pspCourseDetail .psp-module-row')[openIndex]?.classList.add('open');}
}
window.pspRefreshCourseAccess=async function(courseKey){
  const displayKey=displayKeyForEnrollment(courseKey);
  await loadEnrollmentStatesOnly(displayKey);
  refreshCourseAccessOnly(displayKey);
};

function refreshClassPanel(){
  if(!currentCourse)return;
  const existing=document.getElementById('pspLiveClassCard');
  const holder=document.createElement('div');
  holder.innerHTML=classAccessPanel(currentCourse,enrollmentState[currentCourse.key]);
  const next=holder.firstElementChild;
  if(existing&&next)existing.replaceWith(next);
  else if(!existing&&next){document.querySelector('#pspCourseDetail .psp-course-sticky-column')?.appendChild(next);}
  bindClassPanel();
}
function bindClassPanel(){
  document.querySelectorAll('#pspLiveClassCard .psp-live-class-toggle').forEach(button=>{
    if(button.dataset.bound==='1')return;button.dataset.bound='1';
    button.addEventListener('click',()=>{
      const row=button.closest('.psp-live-class-row');const list=row.closest('.psp-live-class-list');const was=row.classList.contains('open');
      list.querySelectorAll('.psp-live-class-row.open').forEach(r=>r.classList.remove('open'));
      if(!was)row.classList.add('open');
    });
  });
}
function renderCurrentDetail(key){
  if(!courseDetailAccessible(courseData[key])){window.backToCourseMarketplace();renderMarketplace();return;}
  const page=ensureShell();if(!page)return;
  const market=page.querySelector('.psp-course-marketplace');const detail=page.querySelector('#pspCourseDetail');
  market.classList.add('is-hidden');
  detail.innerHTML=detailMarkup(courseData[key]);
  detail.classList.add('is-open');
  bindDetail();
  const title=document.getElementById('pageTitle');if(title)title.textContent=courseData[key].title;
}
window.openCourseDetail=async function(key){
  const c=courseData[key];if(!c)return;
  const token=++detailRenderToken;
  currentCourse=c;
  // Always refresh enrollment state before rendering paid-course access.
  // This prevents a stale 15-second cache from showing Locked after payment/access changed.
  await loadCourseData(true);
  if(token!==detailRenderToken||!currentCourse||currentCourse.key!==key)return;
  if(!courseDetailAccessible(courseData[key])){window.backToCourseMarketplace();renderMarketplace();return;}
  renderCurrentDetail(key);
  try{history.replaceState(null,'',location.pathname.replace(/index\.html$/,'')+'?open='+encodeURIComponent(key));}catch(_){}
  window.scrollTo({top:0,behavior:'smooth'});
};
window.backToCourseMarketplace=function(){
  detailRenderToken++;
  currentCourse=null;const page=ensureShell();if(!page)return;
  const market=page.querySelector('.psp-course-marketplace');const detail=page.querySelector('#pspCourseDetail');
  detail.classList.remove('is-open');detail.innerHTML='';market.classList.remove('is-hidden');
  const title=document.getElementById('pageTitle');if(title)title.textContent='My Courses';try{history.replaceState(null,'',location.pathname.replace(/index\.html$/,''));}catch(_){}window.scrollTo({top:0,behavior:'smooth'});
};
window.openFreeCourseModules=function(){window.openCourseDetail('basic');};
window.openAdvancedCourseModules=function(){window.openCourseDetail('advanced');};
window.openFundamentalCourseModules=function(){window.openCourseDetail('fundamental');};
window.openEnrolledCourse=function(){window.openCourseDetail(currentCourse?.key||'basic');};
let infinityCoursePollTimer=null,infinityCoursePollBusy=false;
function stopInfinityCoursePoll(){if(infinityCoursePollTimer){clearInterval(infinityCoursePollTimer);infinityCoursePollTimer=null}}
async function pollInfinityCourseStates(){
  if(infinityCoursePollBusy)return;
  const processing=Object.keys(enrollmentState).filter(k=>enrollmentState[k]==='processing');
  if(!processing.length){stopInfinityCoursePoll();return}
  infinityCoursePollBusy=true;
  try{
    const before=JSON.stringify(processing.map(k=>[k,enrollmentState[k],paymentReasonForCourse(k)]));
    await loadEnrollmentStatesOnly();
    const after=JSON.stringify(processing.map(k=>[k,enrollmentState[k],paymentReasonForCourse(k)]));
    if(before!==after){renderMarketplace();if(currentCourse)renderCurrentDetail(currentCourse.key)}
    if(!Object.values(enrollmentState).includes('processing'))stopInfinityCoursePoll();
  }catch(_){ }finally{infinityCoursePollBusy=false}
}
function ensureInfinityCoursePoll(){
  if(!Object.values(enrollmentState).includes('processing')){stopInfinityCoursePoll();return}
  if(!infinityCoursePollTimer)infinityCoursePollTimer=setInterval(pollInfinityCourseStates,3000);
}

window.loadMyCourses=async function(){
  await loadCourseData();
  if(currentCourse){renderCurrentDetail(currentCourse.key);ensureInfinityCoursePoll();return;}
  renderMarketplace();ensureInfinityCoursePoll();
};

function openPage(item){
  ensureShell();
  const nav=item||document.querySelector('.menu-item[data-page="mycourses"],.menu-item[data-page="learn"]');
  if(nav){nav.dataset.page='mycourses';nav.innerHTML='<span class="menu-icon">🎓</span>My Courses';}
  if(typeof window.showPage==='function'){
    window.showPage('mycourses',nav);
    window.backToCourseMarketplace();
    return false;
  }else{
    document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
    document.getElementById('page-mycourses')?.classList.add('active');
    document.querySelectorAll('.menu-item').forEach(x=>x.classList.remove('active'));nav?.classList.add('active');
    window.backToCourseMarketplace();window.loadMyCourses();return false;
  }
}
window.openMyCoursesPage=function(item,event){if(event)event.preventDefault();return openPage(item);};

function init(){
  const wait=()=>{
    const page=ensureShell();if(!page)return setTimeout(wait,120);
    const nav=document.querySelector('.menu-item[data-page="mycourses"],.menu-item[data-page="learn"]');
    if(nav){nav.dataset.page='mycourses';nav.setAttribute('onclick','return openMyCoursesPage(this,event)');nav.innerHTML='<span class="menu-icon">🎓</span>My Courses';}
    loadCourseData().then(renderMarketplace);
  };
  wait();
}
let enrollmentRefreshTimer=0;
window.addEventListener('course-enrollment-updated',event=>{
  const key=displayKeyForEnrollment(event?.detail?.courseKey||currentCourse?.key||'');
  clearTimeout(enrollmentRefreshTimer);
  enrollmentRefreshTimer=setTimeout(async()=>{
    await loadEnrollmentStatesOnly(key);
    refreshCourseAccessOnly(key);
  },80);
});
window.addEventListener('zoom-registration-started',()=>{refreshClassPanel();});
window.addEventListener('zoom-registration-updated',async()=>{await loadCourseClasses();refreshClassPanel();});
window.pspReloadZoomClassLinks=async function(){await loadCourseClasses();refreshClassPanel();};

function subscribeCourseCatalog(){
  const db=client();if(!db)return setTimeout(subscribeCourseCatalog,500);
  if(window.__pspCourseCatalogRealtime)return;
  window.__pspCourseCatalogRealtime=true;
  try{
    db.channel('psp-course-catalog-user-v13').on('postgres_changes',{event:'*',schema:'public',table:'courses'},async()=>{
      await loadCourseData();
      if(currentCourse)renderCurrentDetail(currentCourse.key);else renderMarketplace();
    }).subscribe();
  }catch(e){console.warn('Course catalog realtime unavailable',e);}
}
function subscribeCourseClasses(){
  const db=client();if(!db)return setTimeout(subscribeCourseClasses,500);
  if(window.__pspCourseClassesRealtime)return;
  window.__pspCourseClassesRealtime=true;
  let refreshTimer=0;
  const refresh=()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(async()=>{await loadCourseClasses();refreshClassPanel();},350);};
  try{
    db.channel('psp-course-classes-user-v24')
      .on('postgres_changes',{event:'*',schema:'public',table:'course_classes'},refresh)
      .on('postgres_changes',{event:'*',schema:'public',table:'zoom_course_registrations'},refresh)
      .subscribe();
  }catch(e){console.warn('Course class realtime unavailable',e);}
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{init();subscribeCourseCatalog();subscribeCourseClasses();});else{init();subscribeCourseCatalog();subscribeCourseClasses();}
})();
