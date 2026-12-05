/* Generic chart rendering helpers shared by the sandbox and internal Pine chart.
 * No provider, credentials, persistence, runtime or DOM side effects at load. */
(()=>{'use strict';
function normalizeChartCandle(row){
 const time=Math.floor(row.openTime/1000),{open,high,low,close}=row;
 if(!Number.isSafeInteger(time)||![open,high,low,close].every(Number.isFinite)||high<Math.max(open,close,low)||low>Math.min(open,close))throw Error('Invalid OHLC candle');
 return {time,open,high,low,close};
}
function normalizeChartCandles(rows){
 const values=rows.map(normalizeChartCandle);
 if(values.some((v,i)=>i>0&&v.time<=values[i-1].time))throw Error('Candles must be chronological');
 return values;
}
function projectChartPoint(chart,series,p){
 const x=chart.timeScale().timeToCoordinate(p.time),y=series.priceToCoordinate(p.price);
 return x===null||y===null?null:{x,y};
}
function chartPaneBounds(root,chart){
 return {width:chart.timeScale().width(),height:Math.max(0,root.clientHeight-chart.timeScale().height())};
}
function drawChartGeometry(ctx,rows,project,width,rectangleAlpha){
 function line(x1,y1,x2,y2){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
 for(const row of rows){
  if(row.style?.hidden)continue;
  const [a,b]=row.points.map(p=>project(p));if(!a||(!b&&row.kind!=='horizontal'))continue;
  ctx.strokeStyle=row.color;ctx.fillStyle=row.style?.fillColor||row.color;ctx.lineWidth=row.style?.borderWidth||1.5;
  ctx.setLineDash?.(row.style?.borderStyle==='dashed'?[7,4]:row.style?.borderStyle==='dotted'?[2,3]:[]);
  if(row.kind==='horizontal')line(0,a.y,width,a.y);
  else if(row.kind==='trendline')line(a.x,a.y,b.x,b.y);
  else if(row.kind==='rectangle'){const ext=row.style?.extension;const left=ext==='left'||ext==='both'?0:Math.min(a.x,b.x),right=ext==='right'||ext==='both'?width:Math.max(a.x,b.x),top=Math.min(a.y,b.y),bottom=Math.max(a.y,b.y);ctx.globalAlpha=row.style?.opacity??rectangleAlpha;ctx.fillRect(left,top,right-left,bottom-top);ctx.globalAlpha=1;ctx.strokeRect(left,top,right-left,bottom-top);if(row.style?.text){ctx.fillStyle=row.color;ctx.font='12px system-ui,sans-serif';ctx.textAlign='center';ctx.fillText(row.style.text,(left+right)/2,(top+bottom)/2);ctx.textAlign='start';}}
  else if(row.kind==='fibonacci'){for(const n of [0,.236,.382,.5,.618,.786,1]){const p=row.points[0],q=project({time:p.time,price:p.price+(row.points[1].price-p.price)*n});if(q){line(Math.min(a.x,b.x),q.y,Math.max(a.x,b.x),q.y);ctx.font='11px sans-serif';ctx.fillText(n.toFixed(3),Math.min(a.x,b.x)+4,q.y-3);}}}
 }
}
// One frame per chart; only visual state coalesces, never market events.
// Full bounded snapshot on prolonged hidden-tab backlog or visual history budget rollover.
function createFrameScheduler({set,update,request=globalThis.requestAnimationFrame?.bind(globalThis),cancel=globalThis.cancelAnimationFrame?.bind(globalThis),mono=()=>globalThis.performance?.now?.()??Date.now(),limit=1000,pendingLimit=128,onError=()=>{}}={}){
 if(typeof set!=='function'||typeof update!=='function'||!Number.isSafeInteger(limit)||limit<1||limit>5000||!Number.isSafeInteger(pendingLimit)||pendingLimit<1||pendingLimit>512)throw Error('Invalid frame scheduler');
 let rows=[],pending=new Map(),frame=null,epoch=0,disposed=false,replace=false,lastFrame=null;const durations=[],intervals=[];
 const counts={scheduled:0,completed:0,incremental:0,full:0,coalesced:0,peakPending:0,recoveries:0,errors:0};
 const remember=(a,x)=>{if(a.length>=256)a.shift();a.push(x);};
 function flush(){if(disposed)return;if(frame!==null)cancel?.(frame);frame=null;const begin=mono();if(lastFrame!==null)remember(intervals,begin-lastFrame);lastFrame=begin;try{if(replace){set(rows);counts.full++;replace=false;}else for(const row of pending.values()){update(row);counts.incremental++;}pending.clear();counts.completed++;}catch(e){counts.errors++;pending.clear();replace=true;onError(e);}finally{remember(durations,mono()-begin);}}
 function clear(){epoch++;if(frame!==null){cancel?.(frame);frame=null;}pending.clear();replace=false;}
 function arm(){if(disposed||frame!==null)return;counts.scheduled++;const token=epoch;if(!request){flush();return;}frame=request(()=>{if(!disposed&&token===epoch)flush();});}
 function reset(values){if(disposed)throw Error('Chart closed');clear();rows=values.slice(-limit);set(rows);counts.full++;}
 function push(row){if(disposed)throw Error('Chart closed');const prior=rows.at(-1);if(prior&&row.time<prior.time)throw Error('Out-of-order tick');if(prior&&row.time===prior.time)rows[rows.length-1]=row;else{rows.push(row);if(rows.length>limit){rows.splice(0,Math.max(1,Math.floor(limit/10)));replace=true;counts.recoveries++;}}
  if(pending.has(row.time))counts.coalesced++;
  if(!replace){pending.set(row.time,row);counts.peakPending=Math.max(counts.peakPending,pending.size);if(pending.size>=pendingLimit){pending.clear();replace=true;counts.recoveries++;}}
  arm();
 }
 function dispose(){if(disposed)return;disposed=true;clear();rows=[];}
 return Object.freeze({reset,push,flush,dispose,metrics:()=>({...counts,pending:pending.size,framePending:frame!==null,rows:rows.length,workMs:durations.slice(),intervalMs:intervals.slice()}),snapshot:()=>rows.slice()});
}
Object.defineProperty(globalThis,'PSPChartCore',{value:Object.freeze({normalizeChartCandle,normalizeChartCandles,createFrameScheduler,projectChartPoint,chartPaneBounds,drawChartGeometry}),configurable:false,writable:false});
})();
