// Account-scoped, browser-local preferences. No script source, token, candle, quote or drawing payload is persisted here.
const kinds=new Set(['trendline','rectangle','fibonacci','horizontal','vertical','horizontal-ray','ray','extended','ellipse','triangle','channel','fib-extension','price-label','text','arrow','price-range','date-range','date-price-range','long-position','short-position','crossline','circle','rotated-rectangle','fib-time-zones','fib-fan','pitchfork','info-line','trend-angle','disjoint-channel','flat-channel','regression-trend','fib-channel','fib-circles','fib-spiral','fib-arcs','fib-wedge','fib-trend-time','fib-pitchfan','gann-box','gann-fan','schiff-pitchfork','modified-schiff']);
const resolutions=new Set(['1','5','15','30','60','240','D']),types=new Set(['candles','bars','line','area','heikin','hollow','step','baseline','markers']);
const indicators=new Set(['SMA','EMA','WMA','RMA','HMA','DEMA','TEMA','Bollinger','Donchian','Keltner','RSI','ATR','Momentum','ROC','Williams','Stochastic','CCI','StdDev','MACD','MACross','StochRSI','Supertrend','ADX','SAR','Ichimoku','Pivot','Fractals','Swings']);
const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const symbol=v=>typeof v==='string'&&/^[A-Z0-9._-]{1,32}$/.test(v)?v:null;
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:null;
const unique=(v,test,max)=>Array.isArray(v)?[...new Set(v.filter(test))].slice(0,max):[];
const ident=v=>typeof v==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(v)?v:null;
function layout(v){if(!v||typeof v!=='object'||!ident(v.id)||!text(v.name,60)||!symbol(v.symbol)||!resolutions.has(v.resolution)||!types.has(v.chartType))return null;
 const s=v.settings||{},settings={up:color(s.up)||'#089981',down:color(s.down)||'#f23645',grid:s.grid!==false,mode:[0,1,2,3].includes(s.mode)?s.mode:0,auto:s.auto!==false,margin:Number.isFinite(s.margin)?Math.max(0,Math.min(40,s.margin)):8};
 const studies=Array.isArray(v.indicators)?v.indicators.filter(x=>x&&indicators.has(x.kind)&&Number.isInteger(x.length)&&x.length>=2&&x.length<=500&&color(x.color)).slice(0,10).map(x=>({kind:x.kind,length:x.length,color:x.color,width:[1,2,3,4].includes(x.width)?x.width:2,visible:x.visible!==false})):[];
 const range=v.range&&Number.isFinite(v.range.from)&&Number.isFinite(v.range.to)&&v.range.from<=v.range.to&&v.range.from>0&&v.range.to<4102444800?{from:Math.round(v.range.from),to:Math.round(v.range.to)}:null;
 return {id:v.id,name:text(v.name,60),symbol:v.symbol,resolution:v.resolution,chartType:v.chartType,theme:v.theme==='dark'?'dark':'light',settings,indicators:studies,range};
}
export function validatePreferences(v){
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid preferences');
 const lists=[],ids=new Set();for(const x of Array.isArray(v.watchlists)?v.watchlists.slice(0,8):[]){if(!x||!ident(x.id)||ids.has(x.id)||!text(x.name,40))continue;ids.add(x.id);lists.push({id:x.id,name:text(x.name,40),symbols:unique(x.symbols,x=>!!symbol(x),12)});}
 const layouts=[],layoutIds=new Set();for(const x of Array.isArray(v.layouts)?v.layouts.slice(0,12):[]){const y=layout(x);if(y&&!layoutIds.has(y.id)){layoutIds.add(y.id);layouts.push(y);}}
 return {version:1,theme:v.theme==='dark'?'dark':'light',favoriteTools:unique(v.favoriteTools,x=>kinds.has(x),12),favoriteIntervals:unique(v.favoriteIntervals,x=>resolutions.has(x),7),favoriteSymbols:unique(v.favoriteSymbols,x=>!!symbol(x),30),recentSymbols:unique(v.recentSymbols,x=>!!symbol(x),12),watchlists:lists,activeWatchlist:lists.some(x=>x.id===v.activeWatchlist)?v.activeWatchlist:lists[0]?.id??null,layouts,activeLayout:layouts.some(x=>x.id===v.activeLayout)?v.activeLayout:null};
}
export function createOwnerPreferences({storage,owner,isCurrent}){if(typeof owner!=='string'||!ident(owner)||typeof isCurrent!=='function')throw Error('Invalid preference owner');const key='psp-private-chart-preferences-v1:'+owner;return {load(){if(!isCurrent())throw Error('Owner session unavailable');let raw=storage.getItem(key);if(!raw)return validatePreferences({});if(raw.length>32768)throw Error('Preference storage limit');return validatePreferences(JSON.parse(raw));},save(value){if(!isCurrent())throw Error('Owner session unavailable');const safe=validatePreferences(value),raw=JSON.stringify(safe);if(raw.length>32768)throw Error('Preference storage limit');storage.setItem(key,raw);return safe;}};}
