// Fixture-only rendering of validated native Pine line/box/label objects.
export function createGraphicsOverlay(root,chart,candleSeries){
 const canvas=document.createElement('canvas');canvas.dataset.pineGraphics='true';canvas.setAttribute('aria-hidden','true');
 root.style.position='relative';Object.assign(canvas.style,{position:'absolute',left:'0',top:'0',pointerEvents:'none',zIndex:'1'});root.append(canvas);
 const ctx=canvas.getContext('2d'),layers=new Set();let frame=0,closed=false;
 const dash=s=>s==='style_dashed'?[6,4]:s==='style_dotted'?[2,3]:[];
 const x=(v,loc)=>loc==='bi'?chart.timeScale().logicalToCoordinate(v):chart.timeScale().timeToCoordinate(v/1000);
 const y=v=>candleSeries.priceToCoordinate(v);
 function paint(){
  frame=0;if(closed)return;
  const w=chart.timeScale().width(),h=Math.max(0,root.clientHeight-chart.timeScale().height()),r=window.devicePixelRatio||1;
  if(w>0&&h>0){
   if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);canvas.style.width=w+'px';canvas.style.height=h+'px';}
   ctx.setTransform(r,0,0,r,0,0);ctx.clearRect(0,0,w,h);let drawn=0;
   for(const layer of layers)for(const band of layer.bands){
    for(let i=1;i<band.length;i++){
     const a=band[i-1],b=band[i];if([a.upper,a.lower,b.upper,b.lower].some(v=>v==null))continue;
     const x1=chart.timeScale().timeToCoordinate(a.time),x2=chart.timeScale().timeToCoordinate(b.time),u1=y(a.upper),u2=y(b.upper),l1=y(a.lower),l2=y(b.lower);
     if([x1,x2,u1,u2,l1,l2].some(v=>v==null||!Number.isFinite(v)))continue;
     ctx.fillStyle=b.color;ctx.beginPath();ctx.moveTo(x1,u1);ctx.lineTo(x2,u2);ctx.lineTo(x2,l2);ctx.lineTo(x1,l1);ctx.closePath();ctx.fill();drawn++;
    }
   }
   for(const layer of layers)for(const o of layer.objects){
    ctx.save();ctx.lineWidth=o.width||1;ctx.setLineDash(dash(o.style));
    if(o.kind==='line'){
     let a=x(o.x1,o.xloc),b=x(o.x2,o.xloc),c=y(o.y1),d=y(o.y2);
     if([a,b,c,d].some(v=>v==null||!Number.isFinite(v))){ctx.restore();continue;}
     if(a>b){[a,b]=[b,a];[c,d]=[d,c];}
     if(b!==a){const m=(d-c)/(b-a);if(o.extend==='l'||o.extend==='b'){c+=m*(0-a);a=0;}if(o.extend==='r'||o.extend==='b'){d+=m*(w-b);b=w;}}
     ctx.strokeStyle=o.color;ctx.beginPath();ctx.moveTo(a,c);ctx.lineTo(b,d);ctx.stroke();drawn++;
    }else if(o.kind==='box'){
     let a=x(o.left,o.xloc),b=x(o.right,o.xloc),c=y(o.top),d=y(o.bottom);
     if([a,b,c,d].some(v=>v==null||!Number.isFinite(v))){ctx.restore();continue;}
     if(a>b)[a,b]=[b,a];if(c>d)[c,d]=[d,c];if(o.extend==='l'||o.extend==='b')a=0;if(o.extend==='r'||o.extend==='b')b=w;
     ctx.fillStyle=o.fill;ctx.strokeStyle=o.border;ctx.fillRect(a,c,b-a,d-c);ctx.strokeRect(a,c,b-a,d-c);
     if(o.text){ctx.font='11px sans-serif';ctx.fillStyle=o.textColor;ctx.textAlign='center';ctx.fillText(o.text,(a+b)/2,(c+d)/2,Math.max(1,b-a-4));}drawn++;
    }else if(o.kind==='label'){
     const a=x(o.x,o.xloc),b=y(o.y);if(a==null||b==null){ctx.restore();continue;}
     const font={tiny:9,small:11,normal:12,auto:12,large:16,huge:20}[o.size];ctx.font=font+'px sans-serif';
     const tw=Math.min(300,ctx.measureText(o.text).width)+10,th=font+8;let left=a-tw/2,top=b-th;
     if(o.style==='style_label_up')top=b+4;else if(o.style==='style_label_left'){left=a+4;top=b-th/2;}else if(o.style==='style_label_right'){left=a-tw-4;top=b-th/2;}
     if(o.style!=='style_none'){ctx.fillStyle=o.color;ctx.fillRect(left,top,tw,th);}
     ctx.fillStyle=o.textColor;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(o.text,left+tw/2,top+th/2,tw-8);drawn++;
    }
    ctx.restore();
   }
   canvas.dataset.drawn=String(drawn);
  }
  if(layers.size)frame=requestAnimationFrame(paint);
 }
 function add(objects,bands=[]){const layer={objects,bands};layers.add(layer);if(!frame)frame=requestAnimationFrame(paint);return layer;}
 function remove(layer){layers.delete(layer);if(!frame)frame=requestAnimationFrame(paint);}
 function dispose(){closed=true;cancelAnimationFrame(frame);layers.clear();canvas.remove();}
 return {add,remove,dispose};
}
