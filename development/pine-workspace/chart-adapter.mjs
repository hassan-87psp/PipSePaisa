// Controllable chart adapter. No market-data provider or script execution is embedded here.
import '../../advanced-chart-preview/chart-core.js';
const {normalizeChartCandle,normalizeChartCandles,createFrameScheduler,projectChartPoint,chartPaneBounds}=globalThis.PSPChartCore;
import {createChart,CandlestickSeries,LineSeries,createSeriesMarkers} from 'lightweight-charts';
import {mountPineTables} from './pine-table-overlay.mjs';
import {createGraphicsOverlay} from './pine-graphics-overlay.mjs';
const palette=['#f59e0b','#38bdf8','#a78bfa','#22c55e','#f472b6'];
export function createPineChart(root){
  const chart=createChart(root,{autoSize:true,localization:{locale:'en-US'},layout:{background:{color:'#ffffff'},textColor:'#131722',attributionLogo:true},grid:{vertLines:{color:'#f0f3fa'},horzLines:{color:'#f0f3fa'}},timeScale:{timeVisible:true,secondsVisible:false}});
  const candleSeries=chart.addSeries(CandlestickSeries);
  const active=new Set(),graphics=createGraphicsOverlay(root,chart,candleSeries),markers=createSeriesMarkers(candleSeries,[]);
  function syncMarkers(){markers.setMarkers([...active].flatMap(layer=>layer.markers).sort((a,b)=>a.time-b.time));}
  let disposed=false;
  let lastTime=-Infinity,baseCandles=[];
  function colored(row){let color;for(const layer of active){const c=layer.colors.get(row.time);if(c)color=c;}return color?{...row,color,borderColor:color,wickColor:color}:row;}
  const frames=createFrameScheduler({limit:5000,set:values=>candleSeries.setData(values.map(colored)),update:value=>candleSeries.update(colored(value)),onError:e=>console.warn('Chart render:',e.message)});
  function syncCandleColors(){frames.reset(baseCandles);}
  function setCandles(rows){
    if(disposed)throw new Error('Chart closed');
    const values=normalizeChartCandles(rows);
    const scale=chart.timeScale(),range=scale.getVisibleLogicalRange(),anchor=baseCandles[0]?.time;
    const shift=anchor==null?-1:values.findIndex(c=>c.time===anchor);
    baseCandles=values;syncCandleColors();lastTime=values.at(-1)?.time??-Infinity;
    if(range&&shift>=0&&values.length)scale.setVisibleLogicalRange({from:range.from+shift,to:range.to+shift});else if(values.length)scale.fitContent();
  }
  function updateCandle(row){
    if(disposed)throw new Error('Chart closed');
    const value=normalizeChartCandle(row);if(value.time<lastTime)throw new Error('Out-of-order tick');
    if(value.time===lastTime)baseCandles[baseCandles.length-1]=value;else{baseCandles.push(value);if(baseCandles.length>5000)baseCandles.splice(0,500);}frames.push(value);lastTime=value.time;
  }
  function add(id,plots,settings={}){
    if(disposed)throw new Error('Chart closed');
    const series=[],objects=[],signals=[],bands=[],tables=[],colors=new Map();
    let graphicsLayer=null,unmountTables=null;
    try{
      for(const [i,plot] of plots.entries()){
        if(plot.kind==='graphics'){objects.push(...plot.objects);continue;}
        if(plot.kind==='fill'){bands.push(plot.bands);continue;}
        if(plot.kind==='tables'){tables.push(...plot.tables);continue;}
        if(plot.kind==='candle-colors'){for(const c of plot.colors)colors.set(c.time,c.color);continue;}
        if(plot.kind==='markers'){signals.push(...plot.markers);continue;}
        const line=chart.addSeries(LineSeries,{title:plot.title,color:settings.lineColor||plot.color||palette[i%palette.length],lineWidth:settings.lineWidth||plot.lineWidth||2,priceLineVisible:false});
        series.push(line);line.setData(plot.points.map(p=>p.value==null?{time:p.time}:{time:p.time,value:p.value,...(settings.lineColor?{color:settings.lineColor}:p.color?{color:p.color}:{})}));
      }
      if(objects.length||bands.length)graphicsLayer=graphics.add(objects,bands);
      if(tables.length)unmountTables=mountPineTables(root,tables);
      const layer={id,series,graphicsLayer,markers:signals,unmountTables,colors};active.add(layer);
      try{syncMarkers();if(colors.size)syncCandleColors();}catch(e){active.delete(layer);throw e;}
      return layer;
    }catch(e){for(const line of series)chart.removeSeries(line);if(graphicsLayer)graphics.remove(graphicsLayer);unmountTables?.();syncMarkers();if(colors.size)syncCandleColors();throw e;}
  }
  function remove(layer){if(!active.delete(layer))return;for(const line of layer.series)chart.removeSeries(line);if(layer.graphicsLayer)graphics.remove(layer.graphicsLayer);layer.unmountTables?.();syncMarkers();if(layer.colors.size)syncCandleColors();}
  function dispose(){if(disposed)return;disposed=true;frames.dispose();for(const layer of active)layer.unmountTables?.();active.clear();graphics.dispose();markers.detach();chart.remove();}
  function project(p){return projectChartPoint(chart,candleSeries,p);}
  function onAnchor(fn){const cb=p=>{if(!p.point||typeof p.time!=='number')return;const price=candleSeries.coordinateToPrice(p.point.y);if(Number.isFinite(price)&&price>0)fn({time:p.time,price});};chart.subscribeClick(cb);return ()=>chart.unsubscribeClick(cb);}
  function onNeedOlder(fn){let armed=true;const cb=range=>{if(!range)return;if(range.from>30){armed=true;return;}if(armed&&baseCandles.length){armed=false;fn();}};chart.timeScale().subscribeVisibleLogicalRangeChange(cb);return ()=>chart.timeScale().unsubscribeVisibleLogicalRangeChange(cb);}
  function paneBounds(){return chartPaneBounds(root,chart);}
  return {setCandles,updateCandle,add,remove,dispose,project,onAnchor,paneBounds,renderMetrics:frames.metrics,onNeedOlder,historyView:()=>({range:chart.timeScale().getVisibleLogicalRange(),rows:candleSeries.data().map(r=>({time:r.time,open:r.open,high:r.high,low:r.low,close:r.close}))}),setHistoryView:range=>chart.timeScale().setVisibleLogicalRange(range),layerCount:()=>active.size};
}
