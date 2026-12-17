// Authenticated parent only. The sandbox receives sanitized alert records, never a session/access token.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const kinds=new Set(['cross','above','below']),frequencies=new Set(['once','repeat']);
const ruleFields='id,symbol,kind,price,name,message,frequency,expires_at,active,created_at,armed_at,fired_at,fired_price,fired_count';
const eventFields='id,alert_id,symbol,kind,price,name,message,fired_at,push_state';
function configuration(input,now){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid alert');
 const {kind,price,name,message,frequency,expires_at}=input,end=Date.parse(expires_at);
 if(!kinds.has(kind)||!Number.isFinite(price)||price<=0||price>=1000000||typeof name!=='string'||name.length>80||typeof message!=='string'||message.length>120||!frequencies.has(frequency)||!Number.isFinite(end)||end<=now||end>now+31*86400000)throw Error('Choose valid alert settings and expiration within 31 days.');
 return {kind,price,name:name.trim(),message:message.trim(),frequency,expires_at:new Date(end).toISOString()};
}
export async function backgroundAlertRequest({client,request=fetch,base,key,owner,isCurrent,now=Date.now},m){
 if(!isCurrent()||!uuid.test(owner)||!m||typeof m!=='object'||!['list','create','update','remove'].includes(m.action))return {ok:false,error:'Secure alert session unavailable.'};
 const id=m.id;
 if(m.action!=='list'&&!uuid.test(id||''))return {ok:false,error:'Invalid alert identifier.'};
 try{
  const session=(await client.auth.getSession())?.data?.session;
  if(!isCurrent()||session?.user?.id!==owner||typeof session.access_token!=='string'||!session.access_token)return {ok:false,error:'Secure alert session unavailable.'};
  const headers={apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json',Prefer:'return=representation'},scope='user_id=eq.'+owner,endpoint=base+'/rest/v1/';
  async function call(path,method='GET',body){
   if(!isCurrent())throw Error('Secure alert session unavailable.');
   const r=await request(endpoint+path,{method,headers,signal:AbortSignal.timeout(12000),...(body?{body:JSON.stringify(body)}:{})});
   if(!isCurrent())throw Error('Secure alert session unavailable.');
   let data;try{data=await r.json();}catch{}
   if(!r.ok){const e=Error(r.status===401||r.status===403?'Background alerts require the authorized owner session.':r.status===404||['PGRST205','42P01'].includes(data?.code)?'Background alerts are not activated yet.':r.status===409?'Alert already exists or changed; refresh the list.':data?.code==='P0001'?'Alert limit reached or expiration is invalid.':'Background alert service unavailable.');e.unavailable=r.status===404||['PGRST205','42P01'].includes(data?.code)||r.status===401||r.status===403;throw e;}
   if(!Array.isArray(data))throw Error('Unexpected alert response.');
   return data;
  }
  if(m.action==='list'){
   const [rules,history]=await Promise.all([call('psp_chart_alerts?'+scope+'&select='+ruleFields+'&order=created_at.desc&limit=100'),call('psp_chart_alert_events?'+scope+'&select='+eventFields+'&order=fired_at.desc,id.desc&limit=100')]);
   return {ok:true,rules,history};
  }
  if(m.action==='create'){
   const body={id,symbol:'XAUUSD',...configuration(m.value,now())},rows=await call('psp_chart_alerts?select='+ruleFields,'POST',body);
   return rows.length===1?{ok:true,rule:rows[0]}:{ok:false,error:'Alert not confirmed; refresh the list.'};
  }
  const path='psp_chart_alerts?'+scope+'&id=eq.'+id+'&select='+ruleFields;
  if(m.action==='remove'){const rows=await call(path,'DELETE');return rows.length===1?{ok:true}:{ok:false,error:'Alert not found.'};}
  const value=m.value;
  const body=value&&Object.keys(value).length===1&&typeof value.active==='boolean'?{active:value.active}:configuration(value,now());
  const rows=await call(path,'PATCH',body);
  return rows.length===1?{ok:true,rule:rows[0]}:{ok:false,error:'Alert not found.'};
 }catch(e){return {ok:false,unavailable:e?.unavailable===true,error:e?.message&&['Error'].includes(e.name)?String(e.message).slice(0,160):'Background alert service unavailable.'};}
}
