// Account-bound Pine storage adapter. Never use a service-role key in this module.
import {validateInputOverrides} from './input-overrides.mjs';
export function validateDisplaySettings(value={}) {
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid indicator display settings');
 const {lineColor,lineWidth}=value;
 if(lineColor!==undefined&&(typeof lineColor!=='string'||!/^#[0-9a-fA-F]{6}$/.test(lineColor))||lineWidth!==undefined&&![1,2,3,4].includes(lineWidth))throw Error('Invalid indicator display settings');
 return {...(lineColor!==undefined?{lineColor}:{}),...(lineWidth!==undefined?{lineWidth}:{})};
}
export function createPrivatePineStore(client) {
  async function owner() {
    const {data,error}=await client.auth.getUser();
    if(error || !data?.user?.id || data.user.is_anonymous) throw new Error('Sign in to manage private indicators.');
    return data.user.id;
  }
  const unwrap=({data,error})=>{if(error)throw new Error('Private indicator storage request failed.');return data;};
  function validate(name,source){
    if(typeof name!=='string'||!name.trim()||name.trim().length>120)throw new Error('Enter a name (1–120 characters).');
    if(typeof source!=='string'||new TextEncoder().encode(source).length>262144)throw new Error('Source exceeds 256 KiB.');
    const match=source.match(/^\s*\/\/@version\s*=\s*([56])\s*(?:\r?\n|$)/);
    if(!match)throw new Error('Paste Pine Script beginning with //@version=5 or //@version=6.');
    return {name:name.trim(),source,pine_version:Number(match[1])};
  }
  async function expectedIdentity(expectedOwner){
    const uid=await owner();
    if(expectedOwner!==undefined&&uid!==expectedOwner)throw new Error('Account changed.');
    return uid;
  }
  async function list(){
    const uid=await owner();
    const result=unwrap(await client.from('psp_private_pine_scripts').select('id,name,source,pine_version,enabled,display_settings,input_overrides,updated_at').eq('user_id',uid).order('updated_at',{ascending:false}).limit(100));
    if(await owner()!==uid)throw new Error('Account changed.');
    return result;
  }
  async function save({id,name,source,display_settings,input_overrides,enabled=false},expectedOwner){
    const values=validate(name,source);
    const uid=await expectedIdentity(expectedOwner);
    const table=client.from('psp_private_pine_scripts');
    const fields={...values,display_settings:validateDisplaySettings(display_settings),input_overrides:validateInputOverrides(input_overrides),updated_at:new Date().toISOString(),enabled:enabled===true};
    const query=id?table.update(fields).eq('id',id).eq('user_id',uid):table.insert({...fields,user_id:uid});
    const result=unwrap(await query.select('id,name,source,pine_version,enabled,display_settings,input_overrides,updated_at').single());
    if(await owner()!==uid)throw new Error('Account changed.');
    return result;
  }
  async function remove(id,expectedOwner){
    const uid=await expectedIdentity(expectedOwner);
    const result=unwrap(await client.from('psp_private_pine_scripts').delete().eq('user_id',uid).eq('id',id).select('id').single());
    if(await owner()!==uid)throw new Error('Account changed.');
    return result;
  }
  async function setEnabled(id,enabled,expectedOwner){
    const uid=await expectedIdentity(expectedOwner);
    const result=unwrap(await client.from('psp_private_pine_scripts').update({enabled:enabled===true,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',uid).select('id,enabled').single());
    if(await owner()!==uid)throw new Error('Account changed.');
    return result;
  }
  return {list,save,remove,validate,setEnabled,identity:owner};
}
