// Synthetic public fixtures only. Capture pinned runtime output shapes before implementing graphics mapping.
import {PineTS} from 'pinets';
const candles=Array.from({length:24},(_,i)=>({openTime:1704067200000+i*60000,closeTime:1704067259999+i*60000,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
const fixtures={
 table:'var t=table.new(position.top_right,2,2,bgcolor=color.white)\nif barstate.islast\n    table.cell(t,0,0,"Synthetic",text_color=color.white,bgcolor=color.red,text_size=size.small)\n    table.cell(t,1,1,str.tostring(close),text_color=color.black)\n    table.set_position(t,position.bottom_left)',
 tableClear:'var t=table.new(position.top_right,2,2)\nif barstate.islast\n    table.cell(t,0,0,"Old")\n    table.clear(t,0,0,1,1)\n    table.cell(t,1,1,"New")',
 udt:'type Level\n    float price\n    box zone\nvar array<Level> levels=array.new<Level>()\nif barstate.islast\n    b=box.new(bar_index-2,high,bar_index,low)\n    array.push(levels,Level.new(close,b))\n    q=array.get(levels,0)\n    box.set_right(q.zone,bar_index+5)\n    box.set_bgcolor(q.zone,color.new(color.green,80))\nplot(close)',
 candleColor:'barcolor(close>open?color.green:color.red)',
 mtf:'plot(request.security(syminfo.tickerid,"60",ta.ema(close,3),lookahead=barmerge.lookahead_off),"Higher")',
 maxHistory:'max_bars_back(time,5000)\nplot(close)',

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
