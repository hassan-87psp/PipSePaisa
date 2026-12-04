const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('advanced-chart-preview/preview.js','utf8');
const start=source.indexOf('function parseProviderTime('),end=source.indexOf('function createBiquoteFeed(',start);
assert.ok(start>=0&&end>start);
const {normalizeTick,isFreshQuote,parseProviderTime}=vm.runInNewContext(source.slice(start,end)+';({normalizeTick,isFreshQuote,parseProviderTime})');
const now=Date.parse('2026-12-04T14:42:23Z');
const raw={symbol:'XAUUSD',bid:3734.1,ask:3734.3,timestamp:'2026-12-04T14:42:22Z',time:'2026.12.04 14:42:22',lastQuoteAt:'2026-12-04T14:42:22Z',stale:false,marketState:'open',quoteAgeSeconds:1};
test('fresh UTC provider quotes accepted in '+process.env.TZ,()=>{
 const q=normalizeTick(raw,'XAUUSD');assert.equal(q.time,now-1000);assert.equal(isFreshQuote(q,now),true);
 assert.equal(parseProviderTime('2026-12-04T22:42:22+08:00'),now-1000);
 assert.equal(normalizeTick({...raw,timestamp:undefined},'XAUUSD'),null);
 assert.equal(normalizeTick({...raw,timestamp:'2026-12-04T14:42:22'},'XAUUSD'),null);
 assert.equal(normalizeTick({...raw,symbol:'EURUSD'},'XAUUSD'),null);
});
test('provider stale and closed flags, age and last actual quote take precedence',()=>{
 for(const override of [{stale:true},{marketState:'closed'},{quoteAgeSeconds:40},{lastQuoteAt:'2026-12-04T14:40:00Z'},{timestamp:'2026-12-04T15:42:22Z',lastQuoteAt:undefined}]){
  assert.equal(isFreshQuote(normalizeTick({...raw,...override},'XAUUSD'),now),false,JSON.stringify(override));
 }
 const stream=normalizeTick({symbol:raw.symbol,bid:raw.bid,ask:raw.ask,timestamp:raw.timestamp,time:raw.time},raw.symbol);
 assert.equal(isFreshQuote(stream,now),true);
});
