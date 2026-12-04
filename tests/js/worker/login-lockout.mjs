import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handle} from '../../../deploy/worker.mjs';
test('bloqueo de ingreso: el error de un alumno no bloquea a la clase que comparte IP',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  for(const f of ['0001_class_access.sql','0002_calculation_quotas.sql','0003_recoverable_class_codes.sql','0004_student_projects.sql','0005_class_usernames.sql','0006_teaching_structure.sql','0007_managed_accounts.sql'])db.exec(readFileSync(new URL('../../../migrations/'+f,import.meta.url),'utf8'));
  const d1={prepare(sql){return {bind(...params){return {async first(){return db.prepare(sql).get(...params)||null},async run(){db.prepare(sql).run(...params);return {success:true}},async all(){return {results:db.prepare(sql).all(...params)}}}},async all(){return {results:db.prepare(sql).all()}}}}};
  const env={SIM_AUTH_DB:d1,SIM_SESSION_SECRET:'integration-session-secret-not-for-production',SIM_ADMIN_PASSWORD:'integration-admin-password-not-for-production'};
  const post=(name,body,cookie='',ip='198.51.100.7')=>handle(new Request('https://sim.test/api/auth/'+name,{method:'POST',headers:{Origin:'https://sim.test','Content-Type':'application/json',Cookie:cookie,'CF-Connecting-IP':ip},body:JSON.stringify(body)}),env);
  const admin=await post('login',{username:'admin',password:env.SIM_ADMIN_PASSWORD},'','203.0.113.1');
  const cookie=admin.headers.get('Set-Cookie').split(';')[0];
  const cls=await (await post('create-class',{label:'Clase',username:'lab-ind',hours:2},cookie,'203.0.113.1')).json();
  const bad=(user)=>post('login',{username:user,password:'XXXXXXXXXXXX'});
  for(let i=0;i<5;i++)assert.equal((await bad('alumno-a')).status,401);
  assert.equal((await bad('alumno-a')).status,429,'el mismo usuario queda limitado');
  assert.equal((await post('login',{username:'lab-ind',password:cls.code})).status,200,'otro usuario desde la misma IP sigue pudiendo ingresar');
  // La administración conserva el límite estricto por IP.
  const wrongAdmin=()=>post('login',{username:'admin',password:'incorrecta-incorrecta'},'','198.51.100.9');
  for(let i=0;i<5;i++)assert.equal((await wrongAdmin()).status,401);
  assert.equal((await wrongAdmin()).status,429);
  // Tope amplio por IP: probar muchos usuarios distintos termina bloqueando a esa IP.
  let blocked=false;
  for(let i=0;i<40&&!blocked;i++)blocked=(await bad('usuario-'+i)).status===429;
  assert.ok(blocked,'el tope por IP corta la enumeración de usuarios');
  assert.equal((await post('login',{username:'lab-ind',password:cls.code})).status,429);
  assert.equal((await post('login',{username:'lab-ind',password:cls.code},'','198.51.100.8')).status,200,'otra IP no se ve afectada');
 }finally{db.close()}
});
