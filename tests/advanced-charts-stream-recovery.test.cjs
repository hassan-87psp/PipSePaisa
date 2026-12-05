const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('advanced-chart-preview/preview.js','utf8');
function fixture(){
 let clock=Date.parse('2026-12-04T12:00:00Z'),seq=0;const timers=new Map(),attempts=[],states=[],quotes=[];
 function timer(fn,ms,repeat){const id=++seq;timers.set(id,{fn,ms,at:clock+ms,repeat});return id;}
 const context={Date,AbortController,document:{hidden:false},setTimeout:(f,n)=>timer(f,n,false),setInterval:(f,n)=>timer(f,n,true),clearTimeout:id=>timers.delete(id),clearInterval:id=>timers.delete(id)};
 const a=source.indexOf('const {intervals,durations,historyCaps,'),b=source.indexOf('// Controllable chart adapter.',a),c=source.indexOf('function createLiveChartController('),d=source.indexOf('const chart=createPineChart',c);
 assert.ok(a>=0&&b>a&&c>b&&d>c);
 const {createLiveChartController}=vm.runInNewContext(fs.readFileSync('advanced-chart-preview/biquote-core.js','utf8')+'\n'+source.slice(a,b)+source.slice(c,d)+';({createLiveChartController})',context);
 const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
 async function advance(ms){const end=clock+ms;while(true){const next=[...timers.entries()].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;const [id,v]=next;clock=v.at;if(v.repeat)v.at+=v.ms;else timers.delete(id);v.fn();await settle();}clock=end;await settle();}
 const feed={candles:async()=>[{openTime:Math.floor(clock/60000)*60000,open:3700,high:3700,low:3700,close:3700,volume:1,isOpen:true}],latest:async()=>{throw Error('fixture REST offline');},subscribe:async(symbol,handlers)=>{const a={symbol,handlers,stopped:false};attempts.push(a);return async()=>{a.stopped=true;};}};
 const controller=createLiveChartController({feed,chart:{setCandles(){},updateCandle(){}},now:()=>clock,onStatus:x=>states.push(x.state),onQuote:x=>quotes.push(x),retryBaseMs:100,silentMs:10000,random:()=>0.5});
 const emit=(a,mid)=>a.handlers.onTick({symbol:a.symbol,time:clock,mid,marketState:'open',stale:false,quoteAgeSeconds:null});
 return {controller,feed,attempts,states,quotes,settle,advance,emit};
}
test('disconnect schedules one reconnect; old connection stops before new subscription and callbacks cannot leak',async()=>{
 const f=fixture();await f.controller.open('XAUUSD','1');await f.settle();assert.equal(f.attempts.length,1);const first=f.attempts[0];f.emit(first,3701);
 first.handlers.onStatus('disconnected');first.handlers.onStatus('error');await f.advance(100);assert.equal(f.attempts.length,2);assert.equal(first.stopped,true);
 const n=f.quotes.length;f.emit(first,9999);assert.equal(f.quotes.length,n);f.emit(f.attempts[1],3702);assert.equal(f.quotes.at(-1).mid,3702);assert.equal(f.states.at(-1),'live');
 await f.controller.dispose();assert.equal(f.attempts[1].stopped,true);await f.advance(60000);assert.equal(f.attempts.length,2);
});
test('silent connection retries only after watchdog deadline; repeated start failures back off',async()=>{
 const f=fixture();await f.controller.open('XAUUSD','1');await f.settle();await f.advance(10000);assert.equal(f.attempts.length,1);
 await f.advance(5100);assert.equal(f.attempts.length,2);assert.equal(f.attempts[0].stopped,true);
 await f.controller.dispose();
 const g=fixture();let failures=0;g.feed.subscribe=async()=>{failures++;throw Error('start failed');};await g.controller.open('XAUUSD','1');await g.settle();assert.equal(failures,1);
 await g.advance(100);assert.equal(failures,2);await g.advance(199);assert.equal(failures,2);await g.advance(1);assert.equal(failures,3);await g.controller.dispose();await g.advance(60000);assert.equal(failures,3);
});
test('switching symbols cancels old retry and ignores late ticks',async()=>{
 const f=fixture();await f.controller.open('XAUUSD','1');await f.settle();const first=f.attempts[0];first.handlers.onStatus('disconnected');await f.controller.open('EURUSD','5');await f.settle();await f.advance(100);
 assert.equal(f.attempts.length,2);assert.equal(first.stopped,true);const n=f.quotes.length;f.emit(first,9999);assert.equal(f.quotes.length,n);f.emit(f.attempts[1],1.08);assert.equal(f.quotes.at(-1).symbol,'EURUSD');await f.controller.dispose();
});

test('REST network errors back off and closed market is not presented as live',async()=>{
 const f=fixture();let calls=0;f.feed.latest=async()=>{calls++;if(calls<=2)throw Error('network outage');return {symbol:'XAUUSD',time:Date.parse('2026-12-04T11:00:00Z'),mid:3699,marketState:'closed',stale:true,quoteAgeSeconds:3600};};
 await f.controller.open('XAUUSD','1');await f.settle();assert.equal(calls,1);
 await f.advance(1000);assert.equal(calls,1);
 await f.advance(1000);assert.equal(calls,2);
 await f.advance(3999);assert.equal(calls,2);
 await f.advance(1);assert.equal(calls,3);assert.equal(f.states.at(-1),'market-closed');assert.equal(f.quotes.at(-1).live,false);
 await f.advance(20000);assert.equal(calls,3);assert.equal(f.states.at(-1),'market-closed');
 await f.controller.dispose();
});

test('retry burst is bounded, online resume reopens budget and disposal cancels timers',async()=>{const f=fixture();let failures=0;f.feed.subscribe=async()=>{failures++;throw Error('start failed');};await f.controller.open('XAUUSD','1');await f.advance(60000);assert.equal(failures,5);f.controller.resume();await f.settle();assert.equal(failures,6);await f.controller.dispose();await f.advance(60000);assert.equal(failures,6);});
