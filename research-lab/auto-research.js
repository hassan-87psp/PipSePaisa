/* Generic research screening and recorded-trade stress test. No private strategy source or data. */
(function(root){
'use strict';
const YEARS=['2026','2025','2024','2023','2022','2021','2020'];
const COSTS=[0.2,0.4,0.6];
const FINITE=x=>typeof x==='number'&&Number.isFinite(x);
const valid=s=>s&&Number.isInteger(s.trades)&&s.trades>=0&&FINITE(s.net_r);
const sum=(xs,f)=>xs.reduce((a,x)=>a+f(x),0);
const stableSort=(xs,ys)=>[...xs].sort((a,b)=>{
 const av=ys.map(y=>a.stats[y].net_r),bv=ys.map(y=>b.stats[y].net_r);
 return Math.min(...bv)-Math.min(...av)||sum(bv,v=>v)-sum(av,v=>v)||a.config.localeCompare(b.config)
});
function screenYear(candidates,year,priorYears){
 const retained=[],missing=[],losing=[],empty=[];
 for(const x of candidates){
  const s=x.stats[year];
  if(!valid(s))missing.push(x.config);
  else if(!s.trades)empty.push(x.config);
  else if(s.net_r<=0)losing.push(x.config);
  else retained.push(x);
 }
 return {year,input:candidates.length,retained:stableSort(retained,[...priorYears,year]),missing,losing,empty}
}
function digest(x,ys){
 const stats=Object.fromEntries(ys.map(y=>[y,x.stats[y]]));
 return {config:x.config,tf:x.tf,model:x.model,entry:x.entry,trend:x.trend,direction:x.direction,rr:x.rr,management:x.management,structure:x.structure,buffer:x.buffer,
 stats,trades:sum(ys,y=>stats[y].trades),netR:sum(ys,y=>stats[y].net_r),worstR:Math.min(...ys.map(y=>stats[y].net_r)),
 winPct:sum(ys,y=>stats[y].trades*(stats[y].win_rate??0))/Math.max(1,sum(ys,y=>stats[y].trades)),
 maxDD:ys.every(y=>FINITE(stats[y].max_dd_r))?Math.max(...ys.map(y=>stats[y].max_dd_r)):null,
 strictTarget:ys.every(y=>stats[y].trades>= (y==='2026'?460:480)&&FINITE(stats[y].win_rate)&&stats[y].win_rate>=70&&FINITE(stats[y].pf)&&stats[y].pf>=2&&stats[y].net_r>0)}
}
function replay(records,cost){
 let e=0,peak=0,dd=0,pips=0,pipsPeak=0,pipsDD=0,win=0,gain=0,loss=0,streak=0,maxStreak=0,sl=0;
 const months={};const balances={};
 for(const initial of [300,500,1000,10000])balances[initial]={initial,balance:initial,peak:initial,dd:0,ddPct:0,exhausted:false};
 const rows=[...records].sort((a,b)=>a.exit-b.exit||a.entry-b.entry);
 for(const r of rows){
  if(!FINITE(r.risk)||r.risk<=0||!FINITE(r.gross_r)||!FINITE(r.exit)||!FINITE(r.entry)||r.exit<r.entry)throw Error('Invalid recorded trade');
  const v=r.gross_r-cost/r.risk, p=(r.gross_r*r.risk-cost)*10;
  e+=v;peak=Math.max(peak,e);dd=Math.max(dd,peak-e);
  pips+=p;pipsPeak=Math.max(pipsPeak,pips);pipsDD=Math.max(pipsDD,pipsPeak-pips);sl+=r.risk*10;
  if(v>0){win++;gain+=v;streak=0}else if(v<0){loss-=v;maxStreak=Math.max(maxStreak,++streak)}else streak=0;
  const month=new Date(r.exit*1000).toISOString().slice(0,7);months[month]=(months[month]??0)+p;
  for(const b of Object.values(balances)){
   if(b.exhausted)continue;
   b.balance+=b.balance*0.01*v;b.peak=Math.max(b.peak,b.balance);b.dd=Math.max(b.dd,b.peak-b.balance);b.ddPct=Math.max(b.ddPct,100*(b.peak-b.balance)/b.peak);if(b.balance<=0)b.exhausted=true;
  }
 }
 return {cost,trades:rows.length,netR:e,netPips:pips,drawdownR:dd,drawdownPips:pipsDD,winPct:rows.length?100*win/rows.length:0,pf:loss?gain/loss:null,lossStreak:maxStreak,avgSL:rows.length?sl/rows.length:null,months,accounts:Object.values(balances).map(b=>({...b,profit:b.balance-b.initial}))};
}
function mount({container,all,recorded,loadRecords,assertOwner,isGranted,onSelect}){
 const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e};
 const button=(label,cls)=>el('button',label,cls);
 const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:2}):String(v??'—');
 const title=el('div',undefined,'spread'),start=button('Start optimization','primary'),stop=button('Stop'),exp=button('Export report JSON'),csv=button('Export candidates CSV');
 for(const b of [start,stop,exp,csv])b.style.width='auto';
 stop.disabled=exp.disabled=csv.disabled=true;
 title.append(el('h2','One-click historical screening'),start);
 const note=el('p','Phase 1: screen the actual saved annual simulations, then recompute transaction-cost and theoretical account stress scenarios from available trade records. This is not new candle-level optimization. Keep this tab open; no background server worker has been connected.','labnote');
 const status=el('p','Ready · 2026 → 2020 · positive net R required in every round.','muted');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const progress=el('progress');progress.max=YEARS.length+1;progress.value=0;progress.style.width='100%';progress.setAttribute('aria-label','Optimization progress');
 const controls=el('div',undefined,'spread');controls.append(stop,exp,csv);
 const sections=el('div'),details=el('div'),stress=el('div');
 container.replaceChildren(title,note,status,progress,controls,sections,details,stress);
 let report=null,active=false,cancel=false,token=0,selectedStage=0;
 const sleep=()=>new Promise(r=>setTimeout(r,0));
 function table(target,headers,rows){
  const wrapper=el('div',undefined,'scroll'),t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
  for(const h of headers)tr.append(el('th',h));head.append(tr);
  for(const row of rows){const r=el('tr');for(const x of row){const td=el('td');if(x instanceof HTMLElement)td.append(x);else td.textContent=fmt(x);r.append(td)}body.append(r)}
  t.append(head,body);wrapper.append(t);target.replaceChildren(wrapper)
 }
 function show(){
  if(!report||!isGranted())return;
  const stages=report.stages;
  table(sections,['Year','Input','Positive','Nonpositive','No trades','Missing','70% / PF 2 / frequency target','Candidates'],stages.map((s,i)=>{
   const b=button('View '+s.year);b.onclick=()=>{selectedStage=i;showDetails()};return [s.year,s.input,s.candidates.length,s.losing.length,s.empty.length,s.missing.length,s.candidates.filter(x=>x.strictTarget).length,b]
  }));
  selectedStage=Math.min(stages.length-1,Math.max(0,selectedStage));showDetails();
  if(report.stress.length){
   const t=el('div');table(t,['Config','Year','Cost (price)','Trades','Win %','Net pips','DD pips','Avg SL pips','Max SL streak','Theoretical $1k profit','Balance DD %'],report.stress.map(s=>[s.config,s.year,s.result.cost,s.result.trades,s.result.winPct,s.result.netPips,s.result.drawdownPips,s.result.avgSL,s.result.lossStreak,s.result.accounts.find(a=>a.initial===1000)?.profit,s.result.accounts.find(a=>a.initial===1000)?.ddPct]));
   stress.replaceChildren(el('h3','Recorded-trade cost & account stress'),el('p','Same recorded entries/exits; no lot, margin, recovery, tick or floating-equity model. 1% theoretical balance sizing; Gold convention 1 pip = 0.10 price. Cost scenarios are not independent backtests.','labnote'),t)
  }
 }
 function showDetails(){
  if(!report?.stages.length||!isGranted())return;const stage=report.stages[selectedStage],t=el('div');
  const top=stage.candidates.slice(0,30);
  table(t,['Configuration','Trades (all passed years)','Win %','Total R','Worst year R','Max yearly DD R','Target met*','Inspect'],top.map(x=>{
   const b=button('Inspect');b.onclick=()=>onSelect(x.config);return [x.config,x.trades,x.winPct,x.netR,x.worstR,x.maxDD,x.strictTarget?'Yes':'No',b]
  }));
  details.replaceChildren(el('h3',stage.year+' survivors · '+stage.candidates.length),el('p','Top 30 displayed; all stage candidates included in exports. *Target = frequency, 70% wins, PF ≥ 2 in every passed year; SL and equity drawdown require separate checks. No candidate is forward-validated.','labnote'),t)
 }
 function download(name,contents,type){
  const url=URL.createObjectURL(new Blob([contents],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 async function exportReport(asCsv){
  try{await assertOwner();if(!isGranted()||!report)return;
   if(!asCsv)return download('matrix_auto_screen_report.json',JSON.stringify(report,null,2),'application/json');
   const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
   const lines=[['stage','config','trades','win_pct','net_r','worst_year_r','max_yearly_drawdown_r','frequency_win_pf_target']];
   for(const s of report.stages)for(const c of s.candidates)lines.push([s.year,c.config,c.trades,c.winPct,c.netR,c.worstR,c.maxDD,c.strictTarget]);
   download('matrix_auto_screen_candidates.csv',lines.map(r=>r.map(quote).join(',')).join('\n'),'text/csv')
  }catch(e){if(isGranted())status.textContent='Export unavailable. Verify owner session and retry.'}
 }
 exp.onclick=()=>exportReport(false);csv.onclick=()=>exportReport(true);stop.onclick=()=>{cancel=true;status.textContent='Stopping after current operation…';stop.disabled=true};
 start.onclick=async()=>{
  if(active)return;active=true;cancel=false;const run=++token;start.disabled=true;stop.disabled=false;exp.disabled=csv.disabled=true;progress.value=0;sections.replaceChildren();details.replaceChildren();stress.replaceChildren();selectedStage=0;
  report={version:1,method:'saved annual replay screening plus same-trade cost scenarios; no new entries, no MT5 set files',status:'running',startedAt:new Date().toISOString(),totalConfigs:all.length,stages:[],stress:[],stressErrors:[]};
  const ok=()=>!cancel&&run===token&&isGranted();
  try{
   await assertOwner();if(!ok())return;
   let survivors=all,passed=[],lastNonempty=[];
   for(const year of YEARS){
    if(!ok())break;
    status.textContent='Screening '+year+' · '+survivors.length.toLocaleString()+' candidates';await sleep();
    if(!ok())break;
    const step=screenYear(survivors,year,passed);survivors=step.retained;passed.push(year);
    report.stages.push({year,input:step.input,losing:step.losing,empty:step.empty,missing:step.missing,candidates:survivors.map(x=>digest(x,passed))});
    if(survivors.length)lastNonempty=[...survivors];
    selectedStage=report.stages.length-1;progress.value=report.stages.length;exp.disabled=csv.disabled=false;show();await sleep();
   }
   if(ok()){
    const shortlist=(survivors.length?survivors:lastNonempty).filter(x=>['2025','2026'].every(y=>recorded.has(y+'/'+x.tf)&&valid(x.stats[y]))).slice(0,12);
    report.stressScope={source:survivors.length?'all seven years positive':'last nonempty stage; NOT seven-year survivors',limit:12,count:shortlist.length};
    for(const x of shortlist){
     for(const y of ['2026','2025']){
      if(!ok())break;
      status.textContent='Cost stress · '+x.config+' · '+y;await sleep();
      try{
       const rows=await loadRecords(x,y,ok);
       if(!ok())break;
       if(rows.length!==x.stats[y].trades)throw Error('Trade count mismatch');
       for(const cost of COSTS)report.stress.push({config:x.config,year:y,result:replay(rows,cost)});
       show();
      }catch(e){if(!ok())break;report.stressErrors.push({config:x.config,year:y,error:'Private records unavailable or count/format mismatch'});}
     }
     if(!ok())break;
    }
   }
   if(!isGranted())return;
   report.status=cancel?'stopped':'complete';report.finishedAt=new Date().toISOString();if(!cancel)progress.value=progress.max;
   status.textContent=(cancel?'Stopped':'Completed')+' · '+report.stages.length+' rounds · '+(report.stages.length===YEARS.length?report.stages.at(-1).candidates.length+' seven-year survivors':'partial results only')+' · '+report.stress.length+' cost scenarios. '+(report.stressErrors.length?report.stressErrors.length+' data checks failed; see export. ':'')+'Fresh candle-level optimizer not connected.';
  }catch(e){if(isGranted()){report.status='failed';status.textContent='Screening failed; partial completed stages can be exported.'}}
  finally{active=false;if(isGranted()){start.disabled=false;stop.disabled=true;exp.disabled=csv.disabled=!report?.stages.length;show()}}
 };
}
const api={YEARS,COSTS,screenYear,digest,replay,mount};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PSPAutoResearch=api;
})(typeof globalThis!=='undefined'?globalThis:this);
