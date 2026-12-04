import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
import {handle as workerHandle} from '../../../deploy/worker.mjs';
const db={prepare(){return {bind(){return {async first(){return {role:'admin',class_id:null,expires_at:Math.floor(Date.now()/1000)+3600}}}}}}};
const handle=(request,env)=>{
  const headers=new Headers(request.headers);headers.set('Cookie','sim_session='+('a'.repeat(64)));
  return workerHandle(new Request(request,{headers}),{SIM_AUTH_DB:db,SIM_SESSION_SECRET:'test-only-session-secret-at-least-32-char',SIM_ADMIN_PASSWORD:'test-only-admin-passphrase-at-least-20-chars',...env});
};
const env={ENGINE_URL:'https://windows.example',ORIGIN_KEY:'windows-secret',DEBIAN_ENGINE_URL:'https://debian.example',DEBIAN_ORIGIN_KEY:'debian-secret',
  CLOUD_ENGINE_URL:'https://cloud.example',CLOUD_ORIGIN_KEY:'cloud-secret'};
const ask=(extra={},e=env)=>handle(new Request('https://sim.lemeit.ar/api/catalog',extra),e);

test('si el motor elegido no se puede contactar, responde el respaldo en la nube y lo indica',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push([url,options.headers['X-Origin-Key']]);
    if(url.startsWith('https://windows.example'))throw new TypeError('fetch failed');
    return Response.json({compound_count:7});
  });
  const response=await ask();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('X-SIM-Engine-Fallback'),'cloud');
  assert.equal(response.headers.get('X-Origin-Key'),null);
  assert.equal((await response.json()).compound_count,7);
  assert.deepEqual(calls,[['https://windows.example/api/catalog','windows-secret'],['https://cloud.example/api/catalog','cloud-secret']]);
});
test('un túnel caído (respuesta que no es JSON) también activa el respaldo',async t=>{
  t.mock.method(globalThis,'fetch',async url=>url.startsWith('https://debian.example')?new Response('error code: 1033',{status:530,headers:{'Content-Type':'text/plain'}}):Response.json({ok:true}));
  const response=await ask({headers:{'X-SIM-Engine':'debian'}});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('X-SIM-Engine-Fallback'),'cloud');
});
test('un motor que responde JSON, aunque esté ocupado, no deriva a la nube',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{assert.ok(url.startsWith('https://windows.example'));return Response.json({error:'Motor ocupado'},{status:409});});
  const response=await ask();
  assert.equal(response.status,409);
  assert.equal(response.headers.get('X-SIM-Engine-Fallback'),null);
});
test('sin respaldo configurado el error es el de siempre',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('fetch failed');});
  const {CLOUD_ENGINE_URL,CLOUD_ORIGIN_KEY,...plain}=env;
  const response=await ask({},plain);
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/no se intentará calcular en otro motor/);
});
test('tiempo agotado no reintenta en la nube',async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;throw new DOMException('timeout','TimeoutError');});
  const response=await ask();
  assert.equal(response.status,503);
  assert.equal(calls,1);
});
test('si también falla la nube, informa error sin exponer claves',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('fetch failed');});
  const response=await ask();
  assert.equal(response.status,503);
  const text=JSON.stringify(await response.json());
  assert.ok(!text.includes('cloud-secret')&&!text.includes('windows-secret'));
});
