import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDrawingFrame} from './drawing-frame-bridge.mjs';
import {createDrawingPortClient} from './drawing-port.mjs';
test('frame bridge rejects wrong frame/origin/nonce and revokes on account change',async()=>{
 let uid='A',handler,transfers=0,port;
 const win={location:new URL('https://www.pipsepaisa.com/dashboard/'),addEventListener(type,h){handler=h},removeEventListener(type,h){if(handler===h)handler=null}};
 const frame={src:'https://www.pipsepaisa.com/advanced-chart-preview/?v=10',isConnected:true,contentWindow:{postMessage(m,origin,ports){transfers++;assert.equal(m.nonce,'fixture');port=ports[0]}}};
 const client={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(){return {select(){return this},eq(){return this},maybeSingle:async()=>({data:{drawings:[]}})}}};
 const bridge=prepareDrawingFrame({frame,client,owner:'A',isCurrent:()=>uid==='A',windowObject:win,nonce:'fixture'});
 const data={type:'psp-drawing-ready',nonce:'fixture'};
 try{
  assert.equal(new URL(bridge.url).hash,'#drawing=fixture');
  await handler({source:{},origin:'null',data});await handler({source:frame.contentWindow,origin:'https://evil.test',data});await handler({source:frame.contentWindow,origin:'null',data:{...data,nonce:'wrong'}});
  assert.equal(transfers,0);
  await handler({source:frame.contentWindow,origin:'null',data});assert.equal(transfers,1);
  await handler({source:frame.contentWindow,origin:'null',data});assert.equal(transfers,1);
  const child=createDrawingPortClient(port,{timeoutMs:50});
  try{assert.deepEqual(await child.load('XAUUSD','1'),[]);uid='B';await assert.rejects(child.load('XAUUSD','1'),/timed out|failed/);}finally{child.close()}
 }finally{bridge.dispose();assert.equal(handler,null)}
});
