// Browser-dependent Pine alerts: rules and history stay in this browser and are evaluated only while the chart is open.
const MAX=200;
export function createPineAlerts(owner,{storage=globalThis.localStorage,now=Date.now}={}){
 const key='psp-pine-alerts:'+owner;let state={rules:{},history:[]};
 try{const raw=JSON.parse(storage?.getItem(key)??'null');if(raw&&typeof raw==='object'){if(raw.rules&&typeof raw.rules==='object')state.rules=raw.rules;if(Array.isArray(raw.history))state.history=raw.history.slice(0,MAX);}}catch{/* unreadable local settings start empty */}
 const write=()=>{try{storage?.setItem(key,JSON.stringify(state));}catch{/* storage may be unavailable or full */}};
 return {
  rules:id=>({...(state.rules[id]??{})}),history:()=>state.history.slice(),
  setRule(id,title,mode){const rules={...(state.rules[id]??{})};if(mode&&['close','bar','all'].includes(mode))rules[title]=mode;else delete rules[title];if(Object.keys(rules).length)state.rules[id]=rules;else delete state.rules[id];write();return {...rules};},
  forget(id){delete state.rules[id];write();},
  record(alert){const entry={id:alert.id,script:String(alert.script).slice(0,120),title:String(alert.title).slice(0,160),message:String(alert.message??'').slice(0,1000),symbol:String(alert.symbol).slice(0,40),timeframe:String(alert.timeframe).slice(0,8),time:alert.time,confirmed:alert.confirmed===true,at:now()};const same=x=>x.id===entry.id&&x.title===entry.title&&x.time===entry.time&&x.symbol===entry.symbol&&x.timeframe===entry.timeframe&&x.message===entry.message;if(state.history.some(same))return null;state.history=[entry,...state.history].slice(0,MAX);write();return entry;},
  clear(){state.history=[];write();}
 };
}
