// Synthetic public fixtures only. Capture pinned runtime output shapes before implementing graphics mapping.
import {PineTS} from 'pinets';
const candles=Array.from({length:24},(_,i)=>({openTime:1704067200000+i*60000,closeTime:1704067259999+i*60000,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
const fixtures={
 line:'if barstate.islast\n    line.new(bar_index-4, low[4], bar_index, high, color=color.red, width=2)',
 box:'if barstate.islast\n    box.new(bar_index-4, high, bar_index, low[4], bgcolor=color.new(color.red, 80), border_color=color.red)',
 label:'if barstate.islast\n    label.new(bar_index, high, "Synthetic Sell", color=color.red, textcolor=color.white)',
 fill:'a=plot(high,"Upper")\nb=plot(low,"Lower")\nfill(a,b,color=color.new(color.red,80))',
 shape:'plotshape(close>open, title="Synthetic signal", style=shape.triangleup, location=location.belowbar, color=color.green)',
 gaps:'plot(bar_index%2==0?close:na, "Gaps", style=plot.style_linebr)',
 timestamp:'if barstate.islast\n    line.new(time[4], low[4], time, high, xloc=xloc.bar_time, extend=extend.right)'
};
for(const [name,body] of Object.entries(fixtures)){
 try{
  const result=await new PineTS(candles).run('//@version=6\nindicator("Synthetic", overlay=true)\n'+body);
  const plots=Object.fromEntries(Object.entries(result.plots||{}).map(([key,p])=>[key,{keys:Object.keys(p),options:p.options,first:p.data?.find(x=>x.value!=null),last:p.data?.at(-1),size:p.data?.length}]));
  console.log('GRAPHICS_PROBE '+JSON.stringify({name,plots,contextKeys:Object.keys(result).filter(k=>/draw|plot|line|label|box|fill/i.test(k))}));
 }catch(error){console.log('GRAPHICS_PROBE '+JSON.stringify({name,error:String(error.message||error)}));}
}
