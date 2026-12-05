// Internal drawing UI. Anchors are snapped to existing candle timestamps.
import {validateDrawings} from './drawing-store.mjs';
export function mountDrawingTools({root,toolbar,chart,workspace,onError=()=>{}}){
 const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');
 Object.assign(canvas.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:'2'});
 root.style.position='relative';root.append(canvas);
 let selected=null,anchors=[],frame=0,closed=false,busy=false;
 const buttons=[];
 for(const [kind,label] of [['trendline','Trendline'],['rectangle','Rectangle'],['fibonacci','Fibonacci'],['horizontal','Horizontal line']]){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed','false');
  b.onclick=()=>{if(busy)return;selected=kind;anchors=[];for(const [k,x] of buttons)x.setAttribute('aria-pressed',String(k===kind));};
  buttons.push([kind,b]);toolbar.append(b);
 }
 const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
 const undo=document.createElement('button');undo.type='button';undo.textContent='Undo last';
 function reset(){selected=null;anchors=[];for(const [,b] of buttons)b.setAttribute('aria-pressed','false');}
 cancel.onclick=reset;undo.onclick=async()=>{if(busy)return;busy=true;try{await workspace.replace(workspace.rows().slice(0,-1));}catch(e){onError(e.message);}finally{busy=false;}};
 toolbar.append(cancel,undo);
 const unsubscribe=chart.onAnchor(async p=>{
  if(!selected||busy||closed)return;
  anchors.push(p);if(anchors.length<(selected==='horizontal'?1:2))return;
  const row={id:crypto.randomUUID(),kind:selected,points:anchors,color:'#f59e0b'};reset();busy=true;
  try{await workspace.replace(validateDrawings([...workspace.rows(),row]));}catch(e){onError(e.message);}finally{busy=false;}
 });
 const ctx=canvas.getContext('2d');
 function draw(){
  if(closed)return;
  const {width,height}=chart.paneBounds(),ratio=window.devicePixelRatio||1;
  if(width>0&&height>0){
   const w=Math.round(width*ratio),h=Math.round(height*ratio);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;canvas.style.width=width+'px';canvas.style.height=height+'px';}
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
   for(const row of workspace.rows()){
    const [a,b]=row.points.map(p=>chart.project(p));if(!a||(!b&&row.kind!=='horizontal'))continue;
    ctx.strokeStyle=row.color;ctx.fillStyle=row.color;ctx.lineWidth=1.5;
    const line=(x1,y1,x2,y2)=>{ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
    if(row.kind==='horizontal')line(0,a.y,width,a.y);
    else if(row.kind==='trendline')line(a.x,a.y,b.x,b.y);
    else if(row.kind==='rectangle'){ctx.globalAlpha=.15;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.globalAlpha=1;ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);}
    else if(row.kind==='fibonacci'){for(const r of [0,.236,.382,.5,.618,.786,1]){const price=row.points[0].price+(row.points[1].price-row.points[0].price)*r;const q=chart.project({time:row.points[0].time,price});if(q){line(Math.min(a.x,b.x),q.y,Math.max(a.x,b.x),q.y);ctx.font='11px sans-serif';ctx.fillText(r.toFixed(3),Math.min(a.x,b.x)+4,q.y-3);}}}
   }
  }
  frame=requestAnimationFrame(draw);
 }
 frame=requestAnimationFrame(draw);
 return ()=>{closed=true;cancelAnimationFrame(frame);unsubscribe();canvas.remove();for(const [,b] of buttons)b.remove();cancel.remove();undo.remove();};
}
