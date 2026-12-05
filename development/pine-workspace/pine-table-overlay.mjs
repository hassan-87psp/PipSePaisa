// Render bounded validated Pine table output as text-only DOM cells.
export function mountPineTables(root,tables){
 const host=document.createElement('div');host.dataset.pineTables='true';
 root.style.position='relative';Object.assign(host.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:'3',overflow:'hidden'});
 const sizes={auto:12,tiny:9,small:11,normal:12,large:16,huge:20};
 for(const t of tables){
  const table=document.createElement('table');table.dataset.pineTable=t.position;
  const [vert,horiz]=t.position.split('_');
  Object.assign(table.style,{position:'absolute',borderCollapse:'collapse',backgroundColor:t.bg,border:t.frameWidth+'px solid '+t.frame,maxWidth:'95%',maxHeight:'95%'});
  table.style[vert==='top'?'top':vert==='bottom'?'bottom':'top']='8px';
  table.style[horiz==='left'?'left':horiz==='right'?'right':'left']='8px';
  if(vert==='middle')table.style.top='50%';if(horiz==='center')table.style.left='50%';
  table.style.transform='translate('+(horiz==='center'?'-50%':'0')+','+(vert==='middle'?'-50%':'0')+')';
  for(const row of t.cells){const tr=document.createElement('tr');for(const c of row){const td=document.createElement('td');td.textContent=c?.text||'';Object.assign(td.style,{padding:'3px 6px',border:t.borderWidth+'px solid '+t.border,fontFamily:'Arial,sans-serif',fontSize:(sizes[c?.size]||12)+'px',color:c?.color||'#000000',backgroundColor:c?.bg||'transparent',textAlign:c?.align||'center',verticalAlign:c?.valign==='center'?'middle':c?.valign||'middle'});tr.append(td);}table.append(tr);}
  host.append(table);
 }
 root.append(host);return ()=>host.remove();
}
