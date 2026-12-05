// Internal drawing UI. Anchors are snapped to existing candle timestamps.
import '../../advanced-chart-preview/chart-core.js';
const {drawChartGeometry}=globalThis.PSPChartCore;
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
   drawChartGeometry(ctx,workspace.rows(),chart.project,width,.15);
  }
  frame=requestAnimationFrame(draw);
 }
 frame=requestAnimationFrame(draw);
 return ()=>{closed=true;cancelAnimationFrame(frame);unsubscribe();canvas.remove();for(const [,b] of buttons)b.remove();cancel.remove();undo.remove();};
}
