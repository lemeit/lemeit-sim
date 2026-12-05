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
const calc=(engine,e=env)=>handle(new Request('https://sim.lemeit.ar/api/simulate',{method:'POST',headers:{'Content-Type':'application/json',...(engine?{'X-SIM-Engine':engine}:{})},body:'{}'}),e);

test('si el motor elegido no se puede contactar, responde el respaldo en la nube y lo indica',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push([url,options.headers['X-Origin-Key']]);
    if(url.startsWith('https://windows.example'))throw new TypeError('fetch failed');
    return Response.json({compound_count:7});
  });
  const response=await calc();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('X-SIM-Engine-Fallback'),'cloud');
  assert.equal(response.headers.get('X-Origin-Key'),null);
  assert.equal((await response.json()).compound_count,7);
  assert.deepEqual(calls,[['https://windows.example/api/simulate','windows-secret'],['https://cloud.example/api/simulate','cloud-secret']]);
});
test('un túnel caído (respuesta que no es JSON) también activa el respaldo',async t=>{
  t.mock.method(globalThis,'fetch',async url=>url.startsWith('https://debian.example')?new Response('error code: 1033',{status:530,headers:{'Content-Type':'text/plain'}}):Response.json({ok:true}));
  const response=await calc('debian');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('X-SIM-Engine-Fallback'),'cloud');
});
test('las consultas de estado y catálogo nunca se responden con la nube en lugar del motor elegido',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{calls.push(url);throw new TypeError('fetch failed');});
  for(const path of ['/api/status','/api/catalog']){
    const response=await handle(new Request('https://sim.lemeit.ar'+path),env);
    assert.equal(response.status,503);
    assert.equal(response.headers.get('X-SIM-Engine-Fallback'),null);
  }
  assert.ok(calls.every(url=>url.startsWith('https://windows.example')));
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
  const response=await calc(undefined,plain);
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/No se intentó calcular en otro motor/);
  const status=await ask({},plain);
  assert.equal(status.status,503);
  assert.doesNotMatch((await status.json()).error,/calcular/); // una consulta de estado no calcula nada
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
test('el motor de nube se puede elegir de forma explícita, con su propia clave y marcado como nube',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push([url,options.headers['X-Origin-Key']]);return Response.json({state:'ready'});});
  const response=await ask({headers:{'X-SIM-Engine':'cloud'}});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('X-SIM-Engine-Fallback'),'cloud');
  assert.deepEqual(calls,[['https://cloud.example/api/catalog','cloud-secret']]);
});
test('si el motor de nube elegido falla, no se reintenta en otro motor ni en sí mismo',async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;throw new TypeError('fetch failed');});
  const response=await ask({headers:{'X-SIM-Engine':'cloud'}});
  assert.equal(response.status,503);
  assert.equal(calls,1);
  const text=JSON.stringify(await response.json());
  assert.match(text,/de nube/);
  assert.ok(!text.includes('cloud-secret')&&!text.includes('cloud.example'));
});
test('sin variables de nube, elegirla responde 503 sin llamar a ningún motor',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw new Error('no debería llamarse');});
  const {CLOUD_ENGINE_URL,CLOUD_ORIGIN_KEY,...plain}=env;
  const response=await ask({headers:{'X-SIM-Engine':'cloud'}},plain);
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/no está configurado/);
});
