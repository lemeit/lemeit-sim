import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handle} from '../../../deploy/worker.mjs';
import {authorizeCalculation,DEMO_USERNAME,DEMO_PASSWORD} from '../../../deploy/auth.mjs';

function fixture(extra={}){
  const db=new DatabaseSync(':memory:');
  for(const name of ['0001_class_access.sql','0002_calculation_quotas.sql','0003_recoverable_class_codes.sql','0004_student_projects.sql','0005_class_usernames.sql','0006_teaching_structure.sql','0007_managed_accounts.sql'])
    db.exec(readFileSync(new URL('../../../migrations/'+name,import.meta.url),'utf8'));
  const d1={prepare(sql){return {bind(...params){return {
    async first(){return db.prepare(sql).get(...params)||null},
    async run(){const info=db.prepare(sql).run(...params);return {success:true,meta:{changes:info.changes}}},
    async all(){return {results:db.prepare(sql).all(...params)}}
  }},async all(){return {results:db.prepare(sql).all()}}}},batch:async list=>Promise.all(list.map(q=>q.run()))};
  const env={SIM_AUTH_DB:d1,SIM_SESSION_SECRET:'demo-integration-secret-not-for-production',SIM_ADMIN_PASSWORD:'demo-integration-admin-password-secret',...extra};
  const base='https://sim.test';
  const api=(path,method='GET',payload,cookie='')=>handle(new Request(base+path,{method,headers:{Cookie:cookie,...(method==='GET'?{}:{Origin:base,'Content-Type':'application/json'})},...(method==='GET'?{}:{body:JSON.stringify(payload||{})})}),env);
  return {db,env,api,close:()=>db.close()};
}
const demoLogin=async f=>{
  const r=await f.api('/api/auth/login','POST',{username:DEMO_USERNAME,password:DEMO_PASSWORD});
  assert.equal(r.status,200,await r.clone().text());
  assert.equal((await r.json()).role,'demo');
  const cookie=r.headers.get('Set-Cookie');
  assert.match(cookie,/Max-Age=3600/);
  return cookie.split(';')[0];
};

test('demo: entra con la clave pública, usa el editor y no toca nube, clases ni D1',async()=>{
  const f=fixture();
  try{
    const cookie=await demoLogin(f);
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM sessions').get().n,0,'la demo no crea filas de sesión');
    const me=await (await f.api('/api/auth/me','GET',null,cookie)).json();
    assert.equal(me.authenticated,true);assert.equal(me.role,'demo');
    assert.ok(me.expires_at-me.server_time<=3600);
    const editor=await f.api('/online','GET',null,cookie);
    assert.notEqual(editor.status,302,'el editor no redirige al ingreso');
    const projects=await f.api('/api/projects','GET',null,cookie);
    assert.equal(projects.status,403);assert.match((await projects.json()).error,/demo/);
    assert.equal((await f.api('/api/projects','POST',{graph:{title:'x'}},cookie)).status,403);
    assert.equal((await f.api('/api/auth/student-identity','POST',{action:'register',alias:'Demo',password:'clave-larga-123'},cookie)).status,403);
    assert.equal((await f.api('/api/auth/list-classes','POST',{},cookie)).status,403);
    assert.equal((await f.api('/api/auth/create-class','POST',{label:'X',hours:1},cookie)).status,403);
    assert.equal((await f.api('/api/auth/accounts/create','POST',{role:'teacher',username:'x-y',name:'X'},cookie)).status,403);
    const admin=await f.api('/admin.html','GET',null,cookie);
    assert.equal(admin.status,302);
    const out=await f.api('/api/auth/logout','POST',{},cookie);assert.equal(out.status,200);
    assert.match(out.headers.get('Set-Cookie'),/Max-Age=0/);
  }finally{f.close();}
});

test('demo: clave incorrecta, cookie alterada y SIM_DEMO=off no dan acceso',async()=>{
  const f=fixture();
  try{
    const wrong=await f.api('/api/auth/login','POST',{username:'demo',password:'otra'});
    assert.equal(wrong.status,401);
    const cookie=await demoLogin(f);
    const raw=cookie.split('=')[1];
    const tampered='sim_session=d'+'ffffffff'+raw.slice(9);
    assert.equal((await (await f.api('/api/auth/me','GET',null,tampered)).json()).authenticated,false);
    f.env.SIM_DEMO='off';
    assert.equal((await (await f.api('/api/auth/me','GET',null,cookie)).json()).authenticated,false,'apagar la demo corta las sesiones abiertas');
    const off=await f.api('/api/auth/login','POST',{username:DEMO_USERNAME,password:DEMO_PASSWORD});
    assert.equal(off.status,403);
  }finally{f.close();}
});

test('demo: el usuario demo no puede asignarse a una clase o cuenta',async()=>{
  const f=fixture();
  try{
    const login=await f.api('/api/auth/login','POST',{role:'admin',password:f.env.SIM_ADMIN_PASSWORD});
    const admin=login.headers.get('Set-Cookie').split(';')[0];
    const r=await f.api('/api/auth/accounts/create','POST',{role:'teacher',username:'demo',name:'Docente demo'},admin);
    assert.equal(r.status,422);
  }finally{f.close();}
});

test('demo: 6 cálculos por minuto por sesión y 120 por hora entre todas las demos',async()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec(readFileSync(new URL('../../../migrations/0002_calculation_quotas.sql',import.meta.url),'utf8'));
    const env={SIM_AUTH_DB:{prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args)||null}}}}}}};
    const one={role:'demo',session_digest:'d'.repeat(64)};
    for(let i=0;i<6;i++)assert.equal((await authorizeCalculation(env,one)).ok,true);
    const seventh=await authorizeCalculation(env,one);
    assert.equal(seventh.response.status,429);assert.match((await seventh.response.json()).error,/6 cálculos por minuto/);
    let ok=6;
    for(let s=0;ok<120;s++){
      const session={role:'demo',session_digest:'e'+String(s).padStart(63,'0')};
      for(let i=0;i<6&&ok<120;i++){assert.equal((await authorizeCalculation(env,session)).ok,true);ok++;}
    }
    const over=await authorizeCalculation(env,{role:'demo',session_digest:'f'.repeat(64)});
    assert.equal(over.ok,false);assert.match((await over.response.json()).error,/límite de cálculos de esta hora/);
    assert.equal((await authorizeCalculation(env,{role:'student',session_digest:'a'.repeat(64)})).ok,true,'las clases no comparten el tope de la demo');
  }finally{db.close();}
});

test('demo: una sesión de clase cuyo identificador empieza con «d» sigue siendo de clase',async()=>{
  const f=fixture();
  try{
    const login=await f.api('/api/auth/login','POST',{role:'admin',password:f.env.SIM_ADMIN_PASSWORD});
    const admin=login.headers.get('Set-Cookie').split(';')[0];
    const cls=await (await f.api('/api/auth/create-class','POST',{label:'Física',hours:1},admin)).json();
    for(let i=0;i<64;i++){
      const r=await f.api('/api/auth/login','POST',{role:'student',code:cls.code});
      const cookie=r.headers.get('Set-Cookie').split(';')[0];
      const me=await (await f.api('/api/auth/me','GET',null,cookie)).json();
      assert.equal(me.role,'student',cookie);
    }
  }finally{f.close();}
});

test('demo: la hora se cuenta por conexión; salir y volver a entrar no la reinicia',async()=>{
  const f=fixture();
  const ip=(path,payload,addr)=>handle(new Request('https://sim.test'+path,{method:'POST',headers:{Origin:'https://sim.test','Content-Type':'application/json','CF-Connecting-IP':addr},body:JSON.stringify(payload)}),f.env);
  try{
    const first=await ip('/api/auth/login',{username:DEMO_USERNAME,password:DEMO_PASSWORD},'203.0.113.7');
    assert.equal(first.status,200);const end=(await first.json()).expires_at;
    // Simula que ya pasaron 50 minutos desde la primera entrada.
    f.db.prepare('UPDATE login_attempts SET window_start=window_start-3000').run();
    const again=await ip('/api/auth/login',{username:DEMO_USERNAME,password:DEMO_PASSWORD},'203.0.113.7');
    assert.equal(again.status,200);
    const left=(await again.json()).expires_at-Math.floor(Date.now()/1000);
    assert.ok(left<=600&&left>500,'quedan unos 10 minutos, no una hora: '+left);
    assert.match(again.headers.get('Set-Cookie'),/Max-Age=(5\d\d|600)$/);
    const other=await ip('/api/auth/login',{username:DEMO_USERNAME,password:DEMO_PASSWORD},'198.51.100.9');
    assert.equal((await other.json()).expires_at>=end,true,'otra conexión tiene su propia hora');
    f.db.prepare('UPDATE login_attempts SET window_start=window_start-700').run();
    const used=await ip('/api/auth/login',{username:DEMO_USERNAME,password:DEMO_PASSWORD},'203.0.113.7');
    assert.equal(used.status,429);assert.match((await used.json()).error,/ya se usó.*volver a probar desde el/);
    f.db.prepare('UPDATE login_attempts SET window_start=window_start-86400').run();
    const renewed=await ip('/api/auth/login',{username:DEMO_USERNAME,password:DEMO_PASSWORD},'203.0.113.7');
    assert.equal(renewed.status,200,'al día siguiente vuelve a tener una hora');
  }finally{f.close();}
});
