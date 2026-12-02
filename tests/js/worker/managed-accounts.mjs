import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {handle} from '../../../deploy/worker.mjs';

test('administración provisiona cuentas y cada rol queda limitado a sus clases',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const migrations=new URL('../../../migrations/',import.meta.url);
  for(const file of readdirSync(migrations).sort())db.exec(readFileSync(new URL(file,migrations),'utf8'));
  const prepare=sql=>{
   const bind=(...args)=>({
    async first(){return db.prepare(sql).get(...args)||null;},
    async all(){return {results:db.prepare(sql).all(...args)};},
    async run(){return {meta:db.prepare(sql).run(...args)};},
    execute(){return {results:db.prepare(sql).all(...args)};},
   });
   return {...bind(),bind};
  };
  const env={
   SIM_SESSION_SECRET:'roles-integration-session-secret-not-for-production',
   SIM_ADMIN_PASSWORD:'roles-integration-admin-password-not-for-production',
   SIM_AUTH_DB:{
    prepare,
    async batch(statements){
     db.exec('BEGIN');
     try{const result=statements.map(statement=>statement.execute());db.exec('COMMIT');return result;}
     catch(error){db.exec('ROLLBACK');throw error;}
    }
   }
  };
  const send=(path,cookie,body)=>handle(new Request('https://sim.test'+path,{
   method:body===undefined?'GET':'POST',
   headers:{Cookie:cookie||'',Origin:'https://sim.test','Content-Type':'application/json'},
   body:body===undefined?undefined:JSON.stringify(body)
  }),env,{'/admin.html':{data:btoa('Panel'),type:'text/html'}});
  const post=(path,body,cookie)=>send('/api/auth/'+path,cookie,body);
  const cookieOf=response=>response.headers.get('Set-Cookie').split(';')[0];
  const admin=cookieOf(await post('login',{username:'admin',password:env.SIM_ADMIN_PASSWORD}));
  const lab=await (await post('create-class',{label:'Prueba de roles',username:'prueba-roles',hours:4},admin)).json();
  const other=await (await post('create-class',{label:'Otra clase',username:'otra-clase',hours:4},admin)).json();
  const provision=(role,name,username)=>post('accounts/create',{role,name,username,class_id:lab.id},admin);
  const teacherResponse=await provision('teacher','Docente de prueba','docente-prueba');
  assert.equal(teacherResponse.status,201);
  const teacher=await teacherResponse.json();
  const studentResponse=await provision('student','Alumno de prueba','alumno-prueba');
  assert.equal(studentResponse.status,201);
  const student=await studentResponse.json();
  assert.equal((await provision('student','Otro alias','prueba-roles')).status,409);
  assert.equal((await provision('student','Alumno de prueba','otro-usuario')).status,409);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM managed_accounts').get().count,2);
  const login=({username,password})=>post('login',{username,password});
  const teacherLogin=await login(teacher),studentLogin=await login(student);
  assert.equal((await teacherLogin.json()).role,'teacher');
  assert.equal((await studentLogin.json()).role,'student');
  const teacherCookie=cookieOf(teacherLogin),studentCookie=cookieOf(studentLogin);
  assert.match(teacherCookie,/^sim_session=m[a-f0-9]{64}$/);
  assert.match(studentCookie,/^sim_session=m[a-f0-9]{64}$/);
  assert.match(admin,/^sim_session=[a-f0-9]{64}$/);
  const me=await (await send('/api/auth/me',studentCookie)).json();
  assert.equal(me.student_name,'Alumno de prueba');
  assert.equal(me.managed_account,true);
  assert.equal((await post('release-student',{},studentCookie)).status,403);

  assert.equal((await send('/admin.html',teacherCookie)).status,200);
  assert.equal((await send('/admin.html',studentCookie)).status,302);
  assert.equal((await post('accounts/list',{},studentCookie)).status,403);
  assert.equal((await post('accounts/list',{},teacherCookie)).status,403);
  const roster=async cookie=>(await (await post('list-classes',{},cookie)).json()).classes;
  assert.deepEqual((await roster(teacherCookie)).map(c=>c.id),[lab.id]);
  assert.equal((await post('renew-class',{id:other.id,hours:4},teacherCookie)).status,404);
  assert.equal((await post('disable-class',{id:other.id},teacherCookie)).status,404);
  assert.equal((await post('update-class',{id:other.id,label:'Otro nombre',username:'otra-clase'},teacherCookie)).status,409);
  const groups=async()=> (await (await post('groups/list',{class_id:lab.id},teacherCookie)).json());
  const createGroup=(label,student_ids)=>post('groups/create',{class_id:lab.id,label,student_ids},teacherCookie);
  const initial=await groups();
  const first=initial.students[0].id;
  assert.equal((await createGroup('Grupo vacío',[])).status,201);
  assert.equal((await createGroup('Trabajo individual',[first])).status,201);
  assert.equal((await createGroup('TRABAJO INDIVIDUAL',[first])).status,409);
  assert.equal((await post('students/create',{role:'teacher',class_id:lab.id,name:'Segundo alumno',username:'segundo-alumno'},teacherCookie)).status,201);
  assert.equal((await post('students/create',{class_id:other.id,name:'No permitido',username:'no-permitido'},teacherCookie)).status,404);
  const second=(await groups()).students.find(entry=>entry.id!==first).id;
  assert.equal((await createGroup('Trabajo compartido',[first,second])).status,201);
  assert.equal((await post('accounts/create',{role:'student',name:'Alumno ajeno',username:'alumno-ajeno',class_id:other.id},admin)).status,201);
  const outside=(await (await post('groups/list',{class_id:other.id},admin)).json()).students[0].id;
  assert.equal((await createGroup('Fuera de clase',[outside])).status,409);
  assert.equal((await post('groups/list',{class_id:other.id},teacherCookie)).status,404);
  assert.equal((await post('groups/list',{class_id:lab.id},studentCookie)).status,403);
  assert.deepEqual((await groups()).groups.map(group=>group.members.length),[0,2,1]);
  const empty=(await groups()).groups[0];
  assert.equal((await post('groups/update',{id:empty.id,class_id:lab.id,label:empty.label,student_ids:[second]},teacherCookie)).status,200);
  assert.equal((await post('groups/update',{id:empty.id,class_id:lab.id,label:empty.label,student_ids:[outside]},teacherCookie)).status,409);
  assert.deepEqual((await groups()).groups[0].student_ids,[second]);
  const newClass=await post('create-class',{label:'Clase docente',username:'clase-docente',hours:4},teacherCookie);
  assert.equal(newClass.status,201);
  assert.ok((await roster(teacherCookie)).some(c=>c.username==='clase-docente'));

  const graph={version:1,title:'Proyecto de prueba',compounds:['Water'],model:'Ideal',nodes:[],edges:[]};
  assert.equal((await send('/api/projects',studentCookie,{graph})).status,201);
  const projects='/api/projects?class_id=';
  const list=await (await send(projects+lab.id,teacherCookie)).json();
  assert.equal(list.projects[0].student_name,'Alumno de prueba');
  const detail='/api/projects/'+list.projects[0].id+'?class_id=';
  assert.equal((await send(detail+lab.id,teacherCookie)).status,200);
  assert.equal((await send(projects+other.id,teacherCookie)).status,404);
  assert.equal((await send(detail+other.id,teacherCookie)).status,404);
  assert.equal((await send(projects+lab.id,teacherCookie,{graph})).status,403);
  assert.equal((await post('accounts/unassign',{id:teacher.id,class_id:lab.id},admin)).status,200);
  assert.equal((await send(projects+lab.id,teacherCookie)).status,404);
  assert.equal((await send(detail+lab.id,teacherCookie)).status,404);
  assert.equal((await post('accounts/assign',{id:teacher.id,class_id:lab.id},admin)).status,200);
  assert.equal((await send(detail+lab.id,teacherCookie)).status,200);
  assert.equal((await post('accounts/disable',{id:teacher.id},admin)).status,200);
  assert.equal((await (await send('/api/auth/me',teacherCookie)).json()).authenticated,false);
  assert.equal((await login(teacher)).status,401);
  const all=await (await post('accounts/list',{},admin)).json();
  assert.equal(all.accounts.length,4);
  for(const account of all.accounts)assert.equal(account.secret_digest,undefined);
 }finally{db.close();}
});
