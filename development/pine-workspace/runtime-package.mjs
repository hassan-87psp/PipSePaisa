// Internal compliance candidate. Writes only to a new directory outside this repository.
import {mkdirSync,copyFileSync,writeFileSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const here=dirname(fileURLToPath(import.meta.url)),out=resolve(process.argv[2]||'');
if(!process.argv[2]||out===here||out.startsWith(here+'/'))throw Error('Use a new external output directory');
mkdirSync(out,{recursive:false,mode:0o700});
const app=['runner.mjs','input-overrides.mjs','pine-output.mjs','snapshot-provider.mjs','isolated-broker.mjs','runtime-service.mjs','runtime-start.mjs','Dockerfile','runtime-install.md','runtime-package.mjs'];
for(const name of app)copyFileSync(join(here,name),join(out,name));
writeFileSync(join(out,'package.json'),JSON.stringify({name:'psp-pine-runtime-review',version:'0.1.0',private:true,type:'module',dependencies:{pinets:'0.13.1'}},null,2)+'\n');
const exec=(bin,args,opts={})=>execFileSync(bin,args,{cwd:out,encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024,...opts});
const meta=JSON.parse(exec('npm',['view','pinets@0.13.1','--json']));
if(meta.version!=='0.13.1'||meta.license!=='AGPL-3.0-only'||!meta.dist?.integrity)throw Error('Unexpected upstream release metadata');
exec('npm',['install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund']);
exec('npm',['ci','--ignore-scripts','--no-audit','--no-fund']);
const notices=join(out,'third-party-notices');mkdirSync(notices);
const dependencyManifest=[];
function visit(dir,prefix=''){
 for(const name of readdirSync(dir)){
  if(name.startsWith('.'))continue;
  const folder=join(dir,name);if(!statSync(folder).isDirectory())continue;
  if(name.startsWith('@')){visit(folder,prefix+name+'/');continue;}
  const pkg=JSON.parse(readFileSync(join(folder,'package.json'),'utf8'));
  const id=(prefix+name+'-'+pkg.version).replaceAll('/','_');const names=readdirSync(folder).filter(x=>/^(licen[cs]e|copying|notice)(\.|$)/i.test(x)&&statSync(join(folder,x)).isFile());
  for(const n of names)copyFileSync(join(folder,n),join(notices,id+'-'+n));
  dependencyManifest.push({name:pkg.name,version:pkg.version,license:pkg.license??null,noticeFiles:names});
  try{if(statSync(join(folder,'node_modules')).isDirectory())visit(join(folder,'node_modules'),prefix+name+'/');}catch{}
 }
}
visit(join(out,'node_modules'));
const pkg=JSON.parse(readFileSync(join(out,'node_modules/pinets/package.json'),'utf8'));
if(pkg.version!=='0.13.1'||pkg.license!=='AGPL-3.0-only')throw Error('Wrong installed PineTS version');
const upstream=typeof meta.gitHead==='string'&&/^[a-f0-9]{40}$/.test(meta.gitHead)?meta.gitHead:null;
writeFileSync(join(out,'UPSTREAM.json'),JSON.stringify({package:'pinets',version:meta.version,license:meta.license,integrity:meta.dist.integrity,tarball:meta.dist.tarball,gitHead:upstream,repository:'https://github.com/LuxAlgo/PineTS',modifiedDependency:false,releaseApproved:false},null,2)+'\n');
writeFileSync(join(out,'DEPENDENCIES.json'),JSON.stringify(dependencyManifest,null,2)+'\n');
// Verify exact source revision when the npm metadata supplies it; no moving branch fallback.
if(upstream){
 const sourceDir=join(out,'upstream-source');
 exec('git',['init',sourceDir]);exec('git',['-C',sourceDir,'fetch','--depth=1','https://github.com/LuxAlgo/PineTS.git',upstream]);
 const revision=exec('git',['-C',sourceDir,'rev-parse','FETCH_HEAD']).trim();if(revision!==upstream)throw Error('Wrong upstream source revision');
 exec('git',['-C',sourceDir,'checkout','--detach',revision]);
 const upstreamPackage=JSON.parse(readFileSync(join(sourceDir,'package.json'),'utf8'));if(upstreamPackage.version!==meta.version)throw Error('Upstream source version mismatch');
}
// Source bundle is a candidate, not a legal release. Exact source and dependency scope still require review.
const hashes=Object.fromEntries([...app,'package.json','package-lock.json','UPSTREAM.json','DEPENDENCIES.json'].map(f=>[f,createHash('sha256').update(readFileSync(join(out,f))).digest('hex')]));
writeFileSync(join(out,'MANIFEST.json'),JSON.stringify({files:hashes,upstreamSourceVerified:!!upstream,releaseApproved:false},null,2)+'\n');
console.log('PASS allowlisted runtime package, lockfile, pinned dependency metadata and third-party notices; exact upstream source '+(upstream?'verified':'requires revision confirmation'));
