(() => {
  if(window.parent===window||new URLSearchParams(location.search).get('embedded')!=='1')return;
  const send=type=>window.parent.postMessage({type},location.origin);
  document.getElementById('back')?.addEventListener('click',e=>{
    e.preventDefault();send('psp-embedded-chart-dashboard');
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')send('psp-embedded-chart-escape');
  });
})();
