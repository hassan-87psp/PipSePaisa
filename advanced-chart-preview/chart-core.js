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
  const [a,b]=row.points.map(p=>project(p));if(!a||(!b&&row.kind!=='horizontal'))continue;
  ctx.strokeStyle=row.color;ctx.fillStyle=row.color;ctx.lineWidth=1.5;
  if(row.kind==='horizontal')line(0,a.y,width,a.y);
  else if(row.kind==='trendline')line(a.x,a.y,b.x,b.y);
  else if(row.kind==='rectangle'){ctx.globalAlpha=rectangleAlpha;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.globalAlpha=1;ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);}
  else if(row.kind==='fibonacci'){for(const n of [0,.236,.382,.5,.618,.786,1]){const p=row.points[0],q=project({time:p.time,price:p.price+(row.points[1].price-p.price)*n});if(q){line(Math.min(a.x,b.x),q.y,Math.max(a.x,b.x),q.y);ctx.font='11px sans-serif';ctx.fillText(n.toFixed(3),Math.min(a.x,b.x)+4,q.y-3);}}}
 }
}
Object.defineProperty(globalThis,'PSPChartCore',{value:Object.freeze({normalizeChartCandle,normalizeChartCandles,projectChartPoint,chartPaneBounds,drawChartGeometry}),configurable:false,writable:false});
})();
