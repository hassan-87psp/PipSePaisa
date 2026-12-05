// Shared bounded output protocol for isolated Pine runner and chart consumer.
// Pinned PineTS 0.13.1 drawing output; no executable values cross the boundary.
const fail=()=>{throw Error('Invalid or unsupported Pine chart output');};
const color=(v,fallback)=>v==null||v===''?fallback:typeof v==='string'&&/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(v)?v:fail();
const num=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e15?v:fail();
const string=(v,n)=>typeof v==='string'&&v.length<=n?v:fail();
const enumValue=(v,values)=>values.includes(v)?v:fail();
function width(v){return Number.isInteger(v)&&v>=1&&v<=10?v:fail();}
function coord(x,xloc,candles){
 if(xloc==='bi'){if(!Number.isSafeInteger(x)||x< -5000||x>candles.length+500)fail();return x;}
 if(xloc==='bt'&&Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000)return x;
 return fail();
}
function graphics(kind,row,candles){
 const xloc=enumValue(row.xloc,['bi','bt']),x=x=>coord(x,xloc,candles),extend=v=>enumValue(v,['none','l','r','b']);
 const style=v=>enumValue(v,['style_solid','style_dashed','style_dotted']);
 if(kind==='line')return {kind,xloc,x1:x(row.x1),y1:num(row.y1),x2:x(row.x2),y2:num(row.y2),color:color(row.color,'#2962ff'),width:width(row.width),style:style(row.style),extend:extend(row.extend)};
 if(kind==='box')return {kind,xloc,left:x(row.left),right:x(row.right),top:num(row.top),bottom:num(row.bottom),border:color(row.border,'#2962ff'),fill:color(row.fill,'#2962ff33'),width:width(row.width),style:style(row.style),extend:extend(row.extend),text:string(row.text??'',512),textColor:color(row.textColor,'#000000')};
 if(kind==='label')return {kind,xloc,x:x(row.x),y:num(row.y),text:string(row.text,512),color:color(row.color,'#2962ff'),textColor:color(row.textColor,'#FFFFFF'),style:enumValue(row.style,['style_label_down','style_label_up','style_none','style_label_left','style_label_right']),size:enumValue(row.size,['auto','tiny','small','normal','large','huge'])};
 return fail();
}
export function validatePineOutput(output,candles){
 if(!Array.isArray(output)||!output.length||output.length>32)fail();
 const times=new Set(candles.map(c=>Math.floor(c.openTime/1000)));
 let objectCount=0,fillCount=0,cellCount=0;
 return output.map(p=>{
  const title=string(p.title,120);
  if(p.kind==='graphics'){
   if(!Array.isArray(p.objects)||!p.objects.length||(objectCount+=p.objects.length)>500)fail();
   return {kind:'graphics',title,objects:p.objects.map(o=>graphics(o.kind,o,candles))};
  }
  if(p.kind==='fill'){
   if(!Array.isArray(p.bands)||(fillCount+=p.bands.length)>candles.length*16)fail();
   return {kind:'fill',title,bands:p.bands.map(b=>{
    if(!times.has(b.time))fail();
    return {time:b.time,upper:b.upper==null?null:num(b.upper),lower:b.lower==null?null:num(b.lower),color:color(b.color,'#00000000')};
   })};
  }
  if(p.kind==='tables'){
   if(!Array.isArray(p.tables)||p.tables.length>9)fail();
   return {kind:'tables',title,tables:p.tables.map(t=>{
    const columns=t.columns,rows=t.rows;
    if(!Number.isInteger(columns)||columns<1||columns>20||!Number.isInteger(rows)||rows<1||rows>40||(cellCount+=columns*rows)>800)fail();
    if(!Array.isArray(t.cells)||t.cells.length!==rows||t.cells.some(row=>!Array.isArray(row)||row.length!==columns))fail();
    const cells=t.cells.map(row=>row.map(c=>c===null?null:{text:string(c.text,512),color:color(c.color,'#000000'),bg:color(c.bg,'#00000000'),size:enumValue(c.size,['auto','tiny','small','normal','large','huge']),align:enumValue(c.align,['left','center','right']),valign:enumValue(c.valign,['top','center','bottom'])}));
    return {columns,rows,cells,position:enumValue(t.position,['top_left','top_center','top_right','middle_left','middle_center','middle_right','bottom_left','bottom_center','bottom_right']),bg:color(t.bg,'#00000000'),border:color(t.border,'#00000000'),frame:color(t.frame,'#00000000'),borderWidth:width(t.borderWidth+1)-1,frameWidth:width(t.frameWidth+1)-1};
   })};
  }
  if(p.kind==='candle-colors'){
   if(!Array.isArray(p.colors)||p.colors.length>candles.length)fail();
   const colors=p.colors.map(c=>{if(!times.has(c.time))fail();return {time:c.time,color:color(c.color,'#00000000')};});
   if(colors.some((v,i)=>i&&v.time<=colors[i-1].time))fail();
   return {kind:'candle-colors',title,colors};
  }
  if(p.kind==='markers'){
   if(!Array.isArray(p.markers)||p.markers.length>candles.length)fail();
   return {kind:'markers',title,markers:p.markers.map(m=>{if(!times.has(m.time))fail();return {time:m.time,position:enumValue(m.position,['aboveBar','belowBar']),shape:enumValue(m.shape,['arrowUp','arrowDown','circle','square']),color:color(m.color,'#2962ff'),text:string(m.text??'',120)};})};
  }
  if(p.kind!==undefined&&p.kind!=='plot')fail();
  if(!Array.isArray(p.points)||p.points.length>candles.length)fail();
  const points=p.points.map(v=>{if(!times.has(v.time))fail();return v.value==null?{time:v.time,value:null}:{time:v.time,value:num(v.value),...(v.color?{color:color(v.color,'#2962ff')}:{})};});
  if(points.some((v,i)=>i&&v.time<=points[i-1].time))fail();
  return {title,points,...(p.color?{color:color(p.color,'#2962ff')}:{}),...(p.lineWidth!==undefined?{lineWidth:enumValue(p.lineWidth,[1,2,3,4])}:{})};
 });
}
export function normalizePineOutput(plots,candles){
 const result=[];
 const names={__lines__:'line',__boxes__:'box',__labels__:'label'};
 for(const [key,p] of Object.entries(plots)){
  const data=p.data||[],style=p.options?.style,title=String(p.title||key).slice(0,120);
  if(key.startsWith('__')){
   const rows=(data.at(-1)?.value||[]).filter(x=>!x._deleted);
   if(!rows.length)continue;
   if(key==='__tables__'){
    const tables=rows.map(t=>{
     if(t.merges?.length||t.cells.some(row=>row.some(c=>c?._merged||c?.width||c?.height)))throw Error('Unsupported Pine table layout');
     return {columns:t.columns,rows:t.rows,position:t.position,bg:t.bgcolor,border:t.border_color,frame:t.frame_color,borderWidth:t.border_width,frameWidth:t.frame_width,cells:t.cells.map(row=>row.map(c=>c?{text:c.text,color:c.text_color,bg:c.bgcolor,size:c.text_size,align:c.text_halign,valign:c.text_valign}:null))};
    });
    result.push({kind:'tables',title,tables});continue;
   }
   if(!names[key])throw Error('Unsupported Pine drawing: '+key);
   if(p.options?.overlay===false)throw Error('Separate indicator panes not supported');
   const objects=rows.map(o=>{
    if(key==='__lines__')return {...o,kind:'line'};
    if(key==='__boxes__')return {...o,kind:'box',border:o.border_color,fill:o.bgcolor,width:o.border_width,style:o.border_style,textColor:o.text_color};
    if(o.yloc!=='pr')throw Error('Unsupported label location');
    return {...o,kind:'label',textColor:o.textcolor};
   });
   result.push({kind:'graphics',title,objects});continue;
  }
  if(p.options?.overlay===false)throw Error('Separate indicator panes not supported');
  if(style==='fill'){
   const a=plots[p.plot1||p.options.plot1],b=plots[p.plot2||p.options.plot2];
   if(!a||!b||a.options?.overlay===false||b.options?.overlay===false)throw Error('Unsupported Pine fill anchors');
   const first=new Map(a.data.map(x=>[x.time,x.value])),second=new Map(b.data.map(x=>[x.time,x.value]));
   result.push({kind:'fill',title,bands:data.map(x=>({time:Math.floor(x.time/1000),upper:Number.isFinite(first.get(x.time))?first.get(x.time):null,lower:Number.isFinite(second.get(x.time))?second.get(x.time):null,color:color(x.options?.color??p.options.color,'#00000000')}))});
   continue;
  }
  if(style==='barcolor'){
   result.push({kind:'candle-colors',title,colors:data.filter(x=>x.value===true&&x.options?.color).map(x=>({time:Math.floor(x.time/1000),color:x.options.color}))});continue;
  }
  if(style==='shape'){
   const shapes={shape_triangle_up:'arrowUp',shape_triangle_down:'arrowDown',shape_arrow_up:'arrowUp',shape_arrow_down:'arrowDown',shape_circle:'circle',shape_square:'square'};
   const positions={AboveBar:'aboveBar',BelowBar:'belowBar'};
   const markers=data.filter(x=>x.value===true||typeof x.value==='number'&&x.value!==0&&Number.isFinite(x.value)).map(x=>({time:Math.floor(x.time/1000),position:positions[x.options?.location||p.options.location],shape:shapes[x.options?.shape||p.options.shape],color:x.options?.color||p.options.color,text:String(x.options?.text||p.options.text||'').slice(0,120)}));
   if(markers.length)result.push({kind:'markers',title,markers});continue;
  }
  if(style&&!['style_line','style_linebr','line'].includes(style))throw Error('Unsupported Pine plot style: '+style);
  if(!data.some(x=>Number.isFinite(x.value)))continue;
  result.push({title,points:data.map(x=>({time:Math.floor(x.time/1000),value:Number.isFinite(x.value)?x.value:null,...(x.options?.color?{color:color(x.options.color,'#2962ff')}:{})})),color:color(data.find(x=>Number.isFinite(x.value))?.options?.color,'#2962ff'),...(p.options?.linewidth!==undefined?{lineWidth:p.options.linewidth}:{})});
 }
 return validatePineOutput(result,candles);
}
