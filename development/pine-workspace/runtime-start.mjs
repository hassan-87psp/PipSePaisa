// Run only on a dedicated, reviewed Docker host behind a TLS reverse proxy.
// Disabled unless all release approvals are explicitly configured.
import {createIsolatedBroker} from './isolated-broker.mjs';
import {createRuntimeService,createSupabaseVerifier} from './runtime-service.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const env=process.env;
const enabled=['PSP_PINE_ENABLED','PSP_LICENSE_APPROVED','PSP_DATA_APPROVED','PSP_ISOLATION_APPROVED','PSP_DATABASE_APPROVED','PSP_SOURCE_APPROVED'].every(k=>env[k]==='true');
if(!env.PSP_SUPABASE_URL||!env.PSP_SUPABASE_PUBLIC_KEY)throw Error('Missing Auth configuration');
let sourceArchive=null;
if(enabled){
 if(!env.PSP_RUNTIME_SOURCE_ARCHIVE||! /^[a-f0-9]{64}$/.test(env.PSP_RUNTIME_SOURCE_SHA256||''))throw Error('Approved corresponding source archive required');
 sourceArchive=env.PSP_RUNTIME_SOURCE_ARCHIVE;if(createHash('sha256').update(readFileSync(sourceArchive)).digest('hex')!==env.PSP_RUNTIME_SOURCE_SHA256)throw Error('Source archive integrity mismatch');
 // Dedicated daemon only: clear stale containers after exclusive service restart.
 const stale=execFileSync('docker',['ps','-aq','--filter','label=psp.pine.isolated=true'],{encoding:'utf8',timeout:5000}).trim().split(/\s+/).filter(Boolean);
 for(const id of stale){if(!/^[a-f0-9]{12,64}$/.test(id))throw Error('Invalid container ID');execFileSync('docker',['rm','-f',id],{stdio:'ignore',timeout:5000});}
 execFileSync('docker',['image','inspect',env.PSP_PINE_IMAGE],{stdio:'ignore',timeout:5000});
}
const broker=createIsolatedBroker({image:env.PSP_PINE_IMAGE});
const service=createRuntimeService({broker,verify:createSupabaseVerifier({url:env.PSP_SUPABASE_URL,publicKey:env.PSP_SUPABASE_PUBLIC_KEY}),origin:'https://www.pipsepaisa.com',enabled,sourceArchive});
service.server.listen(8765,'127.0.0.1');
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>service.dispose());
