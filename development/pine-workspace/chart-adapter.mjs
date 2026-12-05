// Controllable chart adapter. No market-data provider or script execution is embedded here.
import {createChart,CandlestickSeries,LineSeries} from 'lightweight-charts';
const palette=['#f59e0b','#38bdf8','#a78bfa','#22c55e','#f472b6'];
export function createPineChart(root){
  const chart=createChart(root,{autoSize:true,localization:{locale:'en-US'},layout:{background:{color:'#10151f'},textColor:'#d1d5db',attributionLogo:true},grid:{vertLines:{color:'#202838'},horzLines:{color:'#202838'}},timeScale:{timeVisible:true,secondsVisible:false}});
  const candleSeries=chart.addSeries(CandlestickSeries);
  const active=new Set();
  let disposed=false;
  function normalize(row){
    const time=Math.floor(row.openTime/1000);
    const {open,high,low,close}=row;
    if(!Number.isSafeInteger(time)||![open,high,low,close].every(Number.isFinite)||high<Math.max(open,close,low)||low>Math.min(open,close))throw new Error('Invalid OHLC candle');
    return {time,open,high,low,close};
  }
  let lastTime=-Infinity;
  function setCandles(rows){
    if(disposed)throw new Error('Chart closed');
    const values=rows.map(normalize);
    if(values.some((v,i)=>i>0&&v.time<=values[i-1].time))throw new Error('Candles must be chronological');
    candleSeries.setData(values);lastTime=values.at(-1)?.time??-Infinity;chart.timeScale().fitContent();
  }
  function updateCandle(row){
    if(disposed)throw new Error('Chart closed');
    const value=normalize(row);if(value.time<lastTime)throw new Error('Out-of-order tick');
    candleSeries.update(value);lastTime=value.time;
  }
  function add(id,plots,settings={}){
    if(disposed)throw new Error('Chart closed');
    const series=[];
    try{
      for(const [i,plot] of plots.entries()){
        const line=chart.addSeries(LineSeries,{title:plot.title,color:settings.lineColor||palette[i%palette.length],lineWidth:settings.lineWidth||2,priceLineVisible:false});
        series.push(line);line.setData(plot.points);
      }
      const layer={id,series};active.add(layer);return layer;
    }catch(e){for(const line of series)chart.removeSeries(line);throw e;}
  }
  function remove(layer){if(!active.delete(layer))return;for(const line of layer.series)chart.removeSeries(line);}
  function dispose(){if(disposed)return;disposed=true;active.clear();chart.remove();}
  function project(p){const x=chart.timeScale().timeToCoordinate(p.time),y=candleSeries.priceToCoordinate(p.price);return x===null||y===null?null:{x,y};}
  function onAnchor(fn){const cb=p=>{if(!p.point||typeof p.time!=='number')return;const price=candleSeries.coordinateToPrice(p.point.y);if(Number.isFinite(price)&&price>0)fn({time:p.time,price});};chart.subscribeClick(cb);return ()=>chart.unsubscribeClick(cb);}
  function paneBounds(){return {width:chart.timeScale().width(),height:Math.max(0,root.clientHeight-chart.timeScale().height())};}
  return {setCandles,updateCandle,add,remove,dispose,project,onAnchor,paneBounds,layerCount:()=>active.size};
}
