// Parent-origin private encrypted cache. Never store session tokens or encryption keys.
const VERSION=1,DB='psp-private-history-v1',STORE='datasets',MAX_ROWS=500000,MAX_BYTES=64*1024*1024,MAX_FILE=32*1024*1024;
const WIDTH=Object.freeze({'1':60,'5':300,'15':900,'30':1800,'60':3600,'240':14400,D:86400});
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const fail=m=>{throw Error(m);};
const validPrice=x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<1000000;
function guard(signal){if(signal?.aborted)fail('Operation cancelled');}
function exact(o,keys){return o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));}
function slot(owner,resolution){if(typeof owner!=='string'||!owner||owner.length>128||!Object.hasOwn(WIDTH,resolution))fail('Invalid dataset identity');return JSON.stringify([owner,resolution]);}
function validateMeta(m){if(!exact(m,['format','instrument','provider','upstream','resolution','priceBasis','timezone','rights'])||m.format!=='psp-owned-history-v1'||m.instrument!=='XAUUSD'||m.provider!=='owner-created'||m.upstream!=='self-declared'||!Object.hasOwn(WIDTH,m.resolution)||m.priceBasis!=='bid'||m.timezone!=='UTC'||m.rights!=='owner-declared-private-persistence')fail('Only explicitly owner-created, private-persistence-permitted bid datasets are supported. EV and other third-party files remain session-only.');return m;}
function validatePacked(data,m,now=Date.now()){if(!(data instanceof Float64Array)||!data.length||data.length%5||data.length/5>MAX_ROWS)fail('Dataset row limit exceeded');let prior=0;for(let i=0;i<data.length;i+=5){const [t,o,h,l,c]=data.subarray(i,i+5);if(!Number.isSafeInteger(t)||t<946684800||t>Math.floor(now/1000)||t%WIDTH[m.resolution]||t<=prior||![o,h,l,c].every(validPrice)||h<Math.max(o,l,c)||l>Math.min(o,h,c))fail('Invalid chronological UTC bid candle');prior=t;}return data;}
export async function parseOwnedHistory(file,{signal,now=Date.now()}={}){
 guard(signal);if(!file||file.size<1||file.size>MAX_FILE||!file.name?.toLowerCase().endsWith('.json'))fail('Choose a permitted owner-created JSON file up to 32 MiB.');
 const raw=JSON.parse(await file.text());guard(signal);
 if(!exact(raw,['metadata','rows'])||!Array.isArray(raw.rows)||!raw.rows.length||raw.rows.length>MAX_ROWS)fail('Invalid dataset envelope');
 const metadata=validateMeta(raw.metadata),data=new Float64Array(raw.rows.length*5);let previous=0;
 for(let i=0;i<raw.rows.length;i++){const row=raw.rows[i];if(!Array.isArray(row)||row.length!==5||row.some(v=>typeof v!=='number'))fail('Invalid candle row');data.set(row,i*5);if(row[0]<=previous)fail('Duplicate or unordered candle timestamp');previous=row[0];if(i%8192===8191){await new Promise(r=>setTimeout(r,0));guard(signal);}}
 return {metadata:{...metadata},data:validatePacked(data,metadata,now)};
}
const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
async function digest(a){return hex(await crypto.subtle.digest('SHA-256',a));}
async function derive(passphrase,salt){if(typeof passphrase!=='string'||passphrase.length<12||passphrase.length>256)fail('Use a separate cache passphrase of 12–256 characters.');const base=await crypto.subtle.importKey('raw',encoder.encode(passphrase),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
function bytesFor(data){const out=new Uint8Array(data.length*8),v=new DataView(out.buffer);for(let i=0;i<data.length;i++)v.setFloat64(i*8,data[i],true);return out;}
function fromBytes(bytes){if(!bytes.length||bytes.length%40||bytes.length>MAX_ROWS*40)fail('Invalid stored dataset length');const out=new Float64Array(bytes.length/8),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);for(let i=0;i<out.length;i++)out[i]=v.getFloat64(i*8,true);return out;}
function aad(key){return encoder.encode('psp-private-history:v1:'+key);}
async function seal(owner,dataset,passphrase,signal,now){const m=validateMeta(dataset.metadata),key=slot(owner,m.resolution),data=validatePacked(dataset.data,m,now),bytes=bytesFor(data),checksum=await digest(bytes);guard(signal);
 const metadata={...m,owner,version:VERSION,count:data.length/5,earliest:data[0],latest:data[data.length-5],createdAt:now,checksum};
 const head=encoder.encode(JSON.stringify(metadata)),payload=new Uint8Array(4+head.length+bytes.length);new DataView(payload.buffer).setUint32(0,head.length,true);payload.set(head,4);payload.set(bytes,4+head.length);
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),secret=await derive(passphrase,salt);guard(signal);
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(key)},secret,payload);guard(signal);
 return {key,version:VERSION,salt,iv,cipher,size:cipher.byteLength,lastAccess:now};
}
async function unseal(owner,resolution,record,passphrase,signal,now){const key=slot(owner,resolution);if(!record||record.key!==key||record.version!==VERSION||!(record.cipher instanceof ArrayBuffer)||record.cipher.byteLength!==record.size||record.size>MAX_ROWS*40+4096||!(record.salt instanceof Uint8Array)||record.salt.length!==16||!(record.iv instanceof Uint8Array)||record.iv.length!==12)fail('Invalid saved dataset');
 const secret=await derive(passphrase,record.salt);guard(signal);let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:aad(key)},secret,record.cipher);}catch{fail('Wrong passphrase or corrupted saved dataset.');}guard(signal);
 const view=new DataView(plain),n=view.getUint32(0,true);if(n<1||n>4096||n+4>=plain.byteLength)fail('Corrupted dataset metadata');const metadata=JSON.parse(decoder.decode(new Uint8Array(plain,4,n))),bytes=new Uint8Array(plain,4+n);
 const {owner:bound,version,count,earliest,latest,createdAt,checksum,...m}=metadata;validateMeta(m);
 if(bound!==owner||version!==VERSION||m.resolution!==resolution||!Number.isFinite(createdAt)||createdAt>now||checksum!==await digest(bytes))fail('Dataset identity or checksum mismatch');
 const data=validatePacked(fromBytes(bytes),m,now);if(count!==data.length/5||earliest!==data[0]||latest!==data[data.length-5])fail('Stored coverage mismatch');guard(signal);return {metadata:{...metadata,lastAccess:record.lastAccess},data};
}
function connect(name){return new Promise((resolve,reject)=>{const req=indexedDB.open(name,1);let done=false;req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:'key'});req.onerror=()=>{done=true;reject(req.error);};req.onblocked=()=>{done=true;reject(Error('Saved-history database is busy. Close other tabs.'));};req.onsuccess=()=>{if(done){req.result.close();return;}const db=req.result;db.onversionchange=()=>db.close();resolve(db);};});}
function transact(db,mode,signal,work){guard(signal);return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let value,error;const abort=()=>{try{tx.abort();}catch{}};signal?.addEventListener('abort',abort,{once:true});const clean=()=>signal?.removeEventListener('abort',abort);tx.oncomplete=()=>{clean();resolve(value);};tx.onabort=()=>{clean();reject(error||tx.error||Error('Operation cancelled or storage refused'));};tx.onerror=()=>{};try{work(store,v=>{value=v;},e=>{error=e;abort();});}catch(e){error=e;abort();}});}
export function createSavedHistoryStore({owner,authorize,signal,clock=Date.now,name=DB,maxBytes=MAX_BYTES}={}){
 if(typeof authorize!=='function'||!Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>MAX_BYTES)fail('Invalid private cache configuration');
 let busy=false;
 async function gate(opSignal){guard(signal);guard(opSignal);if(await authorize()!==true)fail('Owner authorization required. Connect to the internet and sign in.');guard(signal);guard(opSignal);}
 async function run(opSignal,fn){if(busy)fail('Saved-history operation already running');busy=true;let db;const combined=AbortSignal.any([...(signal?[signal]:[]),...(opSignal?[opSignal]:[])]);try{await gate(combined);db=await connect(name);guard(combined);return await fn(db,combined);}finally{db?.close();busy=false;}}
 const ownKey=k=>{try{const x=JSON.parse(k);return x[0]===owner&&slot(owner,x[1])===k;}catch{return false;}};
 async function list({signal:s}={}){return run(s,(db,a)=>transact(db,'readonly',a,(store,set)=>{const result=[],req=store.openCursor();req.onsuccess=()=>{const c=req.result;if(!c){set(result.sort((a,b)=>b.lastAccess-a.lastAccess));return;}if(ownKey(c.key))result.push({resolution:JSON.parse(c.key)[1],bytes:c.value.size,lastAccess:c.value.lastAccess});c.continue();};}));}
 async function save(dataset,passphrase,{signal:s,evictOldest=false}={}){return run(s,async(db,a)=>{const record=await seal(owner,dataset,passphrase,a,clock());await gate(a);return transact(db,'readwrite',a,(store,set,stop)=>{let bytes=record.size,eligible=[];const req=store.openCursor();req.onsuccess=()=>{const c=req.result;if(c){if(c.key!==record.key){const size=c.value.cipher?.byteLength;if(!Number.isSafeInteger(size)||size<0){stop(Error('Invalid stored size'));return;}bytes+=size;if(ownKey(c.key))eligible.push({key:c.key,size,lastAccess:c.value.lastAccess});}c.continue();return;}if(bytes>maxBytes&&evictOldest){eligible.sort((a,b)=>a.lastAccess-b.lastAccess);for(const old of eligible){if(bytes<=maxBytes)break;store.delete(old.key);bytes-=old.size;}}if(bytes>maxBytes){stop(Error('Private cache quota reached. Delete a saved dataset or explicitly allow eviction.'));return;}store.put(record);set({resolution:dataset.metadata.resolution,bytes:record.size,count:dataset.data.length/5});};});});}
 async function open(resolution,passphrase,{signal:s}={}){return run(s,async(db,a)=>{const key=slot(owner,resolution),record=await transact(db,'readonly',a,(store,set)=>{const req=store.get(key);req.onsuccess=()=>set(req.result);});if(!record)fail('No saved dataset for this timeframe.');const value=await unseal(owner,resolution,record,passphrase,a,clock());await gate(a);const at=clock();await transact(db,'readwrite',a,(store,set)=>{const req=store.get(key);req.onsuccess=()=>{const current=req.result;if(current&&current.size===record.size&&current.iv.every((v,i)=>v===record.iv[i])){current.lastAccess=at;store.put(current);}set(true);};});guard(a);value.metadata.lastAccess=at;return value;});}
 async function remove(resolution,{signal:s}={}){return run(s,(db,a)=>transact(db,'readwrite',a,(store,set)=>{store.delete(slot(owner,resolution));set(true);}));}
 async function clear({signal:s}={}){return run(s,(db,a)=>transact(db,'readwrite',a,(store,set)=>{const req=store.openKeyCursor();req.onsuccess=()=>{const c=req.result;if(c){if(ownKey(c.key))store.delete(c.key);c.continue();}else set(true);};}));}
 return Object.freeze({list,save,open,remove,clear});
}
export const ownedHistoryLimits=Object.freeze({rows:MAX_ROWS,bytes:MAX_BYTES,fileBytes:MAX_FILE});
