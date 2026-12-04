// Separate portal tab registration. Never modifies the original charts page or its widget.
export function createAdvancedChartTab({document:doc=document,showPage,getOwner,mount,enabled=false,onError=()=>{}}){
 let nav=null,page=null,host=null,cleanup=null,epoch=0,activeOwner=null;
 function leave(){epoch++;activeOwner=null;const old=cleanup;cleanup=null;if(old)Promise.resolve().then(old).catch(onError);host?.replaceChildren();}
 function install(){
  if(!enabled||nav)return false;
  const legacyNav=doc.querySelector('#sidebar .menu-item[data-page="charts"]'),legacyPage=doc.getElementById('page-charts');
  if(!legacyNav||!legacyPage)return false;
  nav=doc.createElement('div');nav.className='menu-item';nav.dataset.page='advancedcharts';
  nav.setAttribute('role','button');nav.tabIndex=0;
  const icon=doc.createElement('span');icon.className='menu-icon';icon.textContent='📈';
  nav.append(icon,doc.createTextNode('Advanced Charts'));nav.style.order='7';
  nav.onclick=()=>showPage('advancedcharts',nav);
  nav.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();nav.click();}};
  legacyNav.insertAdjacentElement('afterend',nav);
  page=doc.createElement('div');page.className='page';page.id='page-advancedcharts';
  host=doc.createElement('section');host.setAttribute('aria-label','Advanced Charts');page.append(host);
  legacyPage.insertAdjacentElement('afterend',page);return true;
 }
 async function enter(){
  if(!nav||!host)return;
  leave();const request=epoch;const owner=await getOwner();
  if(request!==epoch)return;
  if(!owner){showPage('charts',doc.querySelector('#sidebar [data-page="charts"]'));return;}
  activeOwner=owner;host.textContent='Loading Advanced Charts…';
  // A detached mount point prevents a slow old mount from altering another session.
  const isolated=doc.createElement('div');host.replaceChildren(isolated);
  try{
   const dispose=await mount(isolated,owner);
   if(request!==epoch||await getOwner()!==owner){isolated.remove();await dispose?.();return;}
   if(request!==epoch){isolated.remove();await dispose?.();return;}
   cleanup=dispose;
  }catch(e){if(request===epoch){host.textContent='Advanced Charts unavailable. Live Charts remains available.';onError(e);}}
 }
 async function accountChanged(){const owner=await getOwner();if(activeOwner&&owner!==activeOwner)leave();}
 function destroy(){leave();nav?.remove();page?.remove();nav=null;page=null;host=null;}
 return {install,enter,leave,accountChanged,destroy};
}
