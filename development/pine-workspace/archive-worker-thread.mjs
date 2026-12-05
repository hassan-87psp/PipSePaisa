import {parentPort,workerData} from 'node:worker_threads';
import {createFixtureArchive,createHistoryArchive,targets} from './history-archive.mjs';
import {createProviderAdapter} from './provider-adapter.mjs';
const {mode,fixtureStart=Date.UTC(2024,0,1),fixtureNow=Date.UTC(2026,0,1),fixtureCounts={},...options}=workerData;
const widths={'1':60000,'5':300000,'15':900000,'30':1800000,'60':3600000,'240':14400000,D:86400000,W:604800000};
let archive,adapters=new Map();
if(mode==='fixture'){
 const readPage=async({context:c,limit,cursor,before,after,from})=>{
  if(!c.provider.startsWith('fixture-'))throw Error('Fixture identity required');const n=fixtureCounts[c.resolution]??c.target,rows=[];
  const row=i=>{const t=c.resolution==='M'?Date.UTC(new Date(fixtureStart).getUTCFullYear(),new Date(fixtureStart).getUTCMonth()+i,1):fixtureStart+i*widths[c.resolution],end=c.resolution==='M'?Date.UTC(new Date(t).getUTCFullYear(),new Date(t).getUTCMonth()+1,1)-1:t+widths[c.resolution]-1;return {...c,symbol:c.providerSymbol,openTime:t,closeTime:end,open:100+i/100,high:102+i/100,low:99+i/100,close:101+i/100,volume:10,tickVolume:10,actualVolume:null,volumeType:'tick',isOpen:false};};
  let end=cursor?Number(cursor):n;while(end>0&&before!=null&&row(end-1).openTime>=before)end--;
  let start=Math.max(0,end-limit);while(start<end&&(after!=null&&row(start).openTime<=after||from!=null&&row(start).openTime<from))start++;
  for(let i=start;i<end;i++)rows.push(row(i));
  return {rows,cursor:start>0&&after==null&&from==null?String(start):null,exhausted:start===0};
 };
 archive=createFixtureArchive({...options,now:()=>fixtureNow,readPage});
}else if(mode==='registry'){
 if(options.series.some(c=>c.pagination))throw Error('No reviewed range-pagination driver');
 archive=createHistoryArchive({...options,approved:true,readPage:async({context:c,limit,signal})=>{const key=c.provider+'/'+c.instrument;let adapter=adapters.get(key);if(!adapter){adapter=createProviderAdapter(c.provider,{use:'history',instrument:c.instrument});adapters.set(key,adapter);}const rows=await adapter.candles(c.providerSymbol,c.resolution,limit,signal);return {rows:rows.map(r=>({...r,contract:c.contract}))};}});
}else throw Error('Unknown archive worker mode');
const allowed=new Set(['load','coverage','synchronize','backupTo','metrics','close']);
parentPort.on('message',async({id,method,args})=>{try{if(!allowed.has(method)||!Array.isArray(args))throw Error('Invalid archive request');const value=await archive[method](...args);if(method==='close')for(const a of adapters.values())await a.dispose();parentPort.postMessage({id,value});}catch(e){parentPort.postMessage({id,error:String(e.message).slice(0,200)});}});
