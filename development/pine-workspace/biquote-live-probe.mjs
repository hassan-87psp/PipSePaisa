// Read-only live provider diagnostic. No user information or private code.
import * as signalR from '@microsoft/signalr';
import {createBiquoteFeed} from './biquote-feed.mjs';
const feed=createBiquoteFeed({signalR});
const wanted=['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','BTCUSD','ETHUSD'];
const active=await feed.active(AbortSignal.timeout(15000));
console.log('Active catalogue:',active.length,'Requested:',wanted.map(s=>({symbol:s,listed:active.some(a=>a.symbol===s)})));
for(const symbol of ['XAUUSD','EURUSD','BTCUSD']){
 try{const bars=await feed.candles(symbol,'1',50,AbortSignal.timeout(15000));console.log('REST',symbol,{bars:bars.length,latest:bars.at(-1)?.openTime,ageMs:Date.now()-(bars.at(-1)?.openTime??0)});}
 catch(e){console.log('REST ERROR',symbol,e.message);}
}
const goldResponse=await fetch('https://biquote.io/api/XAUUSD',{signal:AbortSignal.timeout(15000)});
if(!goldResponse.ok)throw new Error('Gold market-state request failed');
const goldQuote=await goldResponse.json();
const liveSymbol=String(goldQuote.marketState).toLowerCase()==='closed'?'BTCUSD':'XAUUSD';
console.log('Selected actual live instrument',liveSymbol,'Gold market state',goldQuote.marketState);
const ticks=[],started=Date.now();
let stop;
try{
 stop=await feed.subscribe(liveSymbol,{onStatus:s=>console.log('STREAM',s),onTick:t=>ticks.push({received:Date.now(),provider:t.time,mid:t.mid})});
 await new Promise(resolve=>setTimeout(resolve,15000));
 const ages=ticks.map(x=>x.received-x.provider).sort((a,b)=>a-b);
 console.log('LIVE OBSERVATION '+liveSymbol,JSON.stringify({windowMs:Date.now()-started,ticks:ticks.length,distinctPrices:new Set(ticks.map(t=>t.mid)).size,medianTimestampAgeMs:ages.length?ages[Math.floor(ages.length/2)]:null,oldestTimestampAgeMs:ages.at(-1)??null}));
 if(ticks.length<2||new Set(ticks.map(t=>t.mid)).size<2)throw new Error(liveSymbol+' live price movement not demonstrated');
}finally{if(stop)await stop();}
