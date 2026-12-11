// Autorización en el borde de Cloudflare; nunca enviar secretos al navegador ni a los motores.
const utf8=new TextEncoder();
const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
const now=()=>Math.floor(Date.now()/1000);
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
async function digest(secret,message){
  const k=await crypto.subtle.importKey('raw',utf8.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign('HMAC',k,utf8.encode(message)));
}
function configured(env){
 const invalid=[];
 if(!env.SIM_AUTH_DB)invalid.push('SIM_AUTH_DB:missing');
 if(typeof env.SIM_SESSION_SECRET!=='string'||env.SIM_SESSION_SECRET.length<32)invalid.push('SIM_SESSION_SECRET:missing-or-short');
 if(typeof env.SIM_ADMIN_PASSWORD!=='string'||env.SIM_ADMIN_PASSWORD.length<20)invalid.push('SIM_ADMIN_PASSWORD:missing-or-short');
 // Solo nombres y validación; nunca valores ni longitudes de credenciales.
 if(invalid.length)console.warn(JSON.stringify({event:'auth_configuration_invalid',invalid}));
 return invalid.length===0;
}
// Códigos recuperables solo para administración, cifrados y ligados a su clase.
async function classCodeKey(env){
 const material=await crypto.subtle.digest('SHA-256',utf8.encode('sim-class-code:v1:'+env.SIM_SESSION_SECRET));
 return crypto.subtle.importKey('raw',material,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
async function encryptClassCode(env,id,code){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(id)},await classCodeKey(env),utf8.encode(code));
 return 'v1:'+hex(iv)+':'+hex(encrypted);
}
async function decryptClassCode(env,id,value){
 if(typeof value!=='string')return null;
 const parts=value.split(':');if(parts.length!==3||parts[0]!=='v1'||!/^[a-f0-9]{24}$/.test(parts[1])||!/^[a-f0-9]+$/.test(parts[2])||parts[2].length%2)return null;
 const bytes=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
 try{
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(parts[1]),additionalData:utf8.encode(id)},await classCodeKey(env),bytes(parts[2]));
  const code=new TextDecoder().decode(raw);return /^[A-HJ-NP-Z2-9]{12}$/.test(code)?code:null;
 }catch{return null;}
}
function cookie(request){const m=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)sim_session=([md]?[a-f0-9]{64})(?:;|$)/);return m?.[1]||null;}
function randomSession(){return hex(crypto.getRandomValues(new Uint8Array(32)));}
function randomClassCode(){const buf=crypto.getRandomValues(new Uint8Array(12));return [...buf].map(b=>chars[b%chars.length]).join('');}
function sessionCookie(session,maxAge){return 'sim_session='+session+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+maxAge;}
function clearCookie(){return 'sim_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';}
// Demo pública: usuario y clave visibles en la página de acceso. Sesión firmada sin filas en D1,
// sin nube, sin clases y con cuota propia. SIM_DEMO=off la desactiva sin publicar otra versión.
export const DEMO_USERNAME='demo',DEMO_PASSWORD='simprox';
const DEMO_LIFETIME=3600,DEMO_RENEW_AFTER=86400,DEMO_PER_MINUTE=6,DEMO_PER_HOUR_ALL=120;
const demoEnabled=env=>String(env.SIM_DEMO||'on').toLowerCase()!=='off';
const isDemoCookie=raw=>/^d[a-f0-9]{64}$/.test(raw);
async function demoSession(env,raw){
 if(!demoEnabled(env)||!isDemoCookie(raw))return null;
 const expires=parseInt(raw.slice(1,9),16),mac=raw.slice(33);
 if(mac!==(await digest(env.SIM_SESSION_SECRET,'demo:'+raw.slice(1,33))).slice(0,32))return null;
 if(!(expires>now())||expires>now()+DEMO_LIFETIME+60)return null;
 return {role:'demo',class_id:null,class_name:null,class_expires_at:null,student_id:null,student_name:null,expires_at:expires,session_digest:await digest(env.SIM_SESSION_SECRET,'session:'+raw)};
}
// La hora de demo se cuenta por conexión (IP), no por sesión: salir y volver a entrar,
// o abrir otra ventana, continúa la misma hora. Se renueva un día después de empezar.
// Usa login_attempts con un actor propio (failures=0) y la limpieza diaria existente.
async function demoWindow(request,env){
 const db=env.SIM_AUTH_DB,key=await actorKey(request,env,'demo-window'),time=now();
 const row=await db.prepare('SELECT window_start FROM login_attempts WHERE actor_digest=?').bind(key).first();
 let start=row?.window_start;
 if(!Number.isFinite(start)||time>=start+DEMO_RENEW_AFTER){
  start=time;
  await db.prepare('INSERT INTO login_attempts(actor_digest,failures,window_start) VALUES(?,0,?) ON CONFLICT(actor_digest) DO UPDATE SET failures=0,window_start=excluded.window_start').bind(key,start).run();
 }
 return {expires:start+DEMO_LIFETIME,renews:start+DEMO_RENEW_AFTER};
}
async function issueDemo(env,expires){
 const body=expires.toString(16).padStart(8,'0')+hex(crypto.getRandomValues(new Uint8Array(12)));
 return {raw:'d'+body+(await digest(env.SIM_SESSION_SECRET,'demo:'+body)).slice(0,32),lifetime:expires-now()};
}
const demoRenewal=time=>new Date(time*1000).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
async function sessionFor(request,env){
  if(!configured(env))return null;
  const raw=cookie(request);if(!raw)return null;
  // Las sesiones de clase son 64 hex sin prefijo y pueden empezar con «d»: la demo se reconoce por su largo (65).
  if(isDemoCookie(raw))return demoSession(env,raw);
  const key=await digest(env.SIM_SESSION_SECRET,'session:'+raw);
  const managed=raw.startsWith('m');
  const sql=managed
   ?`SELECT CASE WHEN a.teacher_id IS NOT NULL THEN 'teacher' ELSE 'student' END AS role,
     st.class_id, st.id AS student_id, st.alias AS student_name, s.expires_at,
     c.active, c.label AS class_name, c.expires_at AS class_expires,
     s.account_id, a.active AS account_active, a.teacher_id, t.display_name AS teacher_name
     FROM managed_sessions s JOIN managed_accounts a ON a.id=s.account_id
     LEFT JOIN students st ON st.id=a.student_id LEFT JOIN classes c ON c.id=st.class_id
     LEFT JOIN teachers t ON t.id=a.teacher_id WHERE s.session_digest=?`
   :`SELECT s.role,s.class_id,s.student_id,s.expires_at,c.active,c.label AS class_name,
     c.expires_at AS class_expires,st.alias AS student_name FROM sessions s
     LEFT JOIN classes c ON c.id=s.class_id
     LEFT JOIN students st ON st.id=s.student_id AND st.class_id=s.class_id WHERE s.session_digest=?`;
  const result=await env.SIM_AUTH_DB.prepare(sql).bind(key).first();
  if(!result||result.expires_at<=now()||(result.account_id&&!result.account_active))return null;
  if(result.role==='student'&&(!result.active||result.class_expires<=now()))return null;
  return {role:result.role,class_id:result.class_id,class_name:result.role==='student'?result.class_name:null,class_expires_at:result.role==='student'?result.class_expires:null,student_id:result.role==='student'?result.student_id:null,student_name:result.role==='student'?result.student_name:null,expires_at:result.role==='student'?Math.min(result.expires_at,result.class_expires):result.expires_at,session_digest:key,account_id:result.account_id,teacher_id:result.teacher_id,teacher_name:result.teacher_name};
}
async function actorKey(request,env,kind){
 const ip=request.headers.get('CF-Connecting-IP')||'unknown';
 return digest(env.SIM_SESSION_SECRET,'actor:'+kind+':'+ip);
}
async function limited(db,key,max=5){
 const row=await db.prepare('SELECT failures,window_start FROM login_attempts WHERE actor_digest=?').bind(key).first();
 return !!row&&now()-row.window_start<900&&row.failures>=max;
}
async function failed(db,key){
 const time=now();
 await db.prepare('INSERT INTO login_attempts(actor_digest,failures,window_start) VALUES(?,1,?) ON CONFLICT(actor_digest) DO UPDATE SET failures=CASE WHEN ?>=window_start+900 THEN 1 ELSE failures+1 END,window_start=CASE WHEN ?>=window_start+900 THEN ? ELSE window_start END').bind(key,time,time,time,time).run();
}
async function ok(db,key){await db.prepare('DELETE FROM login_attempts WHERE actor_digest=?').bind(key).run();}
// Limpieza de filas vencidas: sin tareas programadas, se ejecuta de forma oportunista al iniciar sesión.
// Conserva un día de historial; solo toca sesiones vencidas, intentos de acceso viejos y cuotas de minutos pasados.
const PRUNE_AFTER_S=86400;
export async function pruneExpired(db,time=now()){
 const cutoff=time-PRUNE_AFTER_S;
 await db.batch([
  db.prepare('DELETE FROM sessions WHERE expires_at<?').bind(cutoff),
  db.prepare('DELETE FROM managed_sessions WHERE expires_at<?').bind(cutoff),
  db.prepare('DELETE FROM login_attempts WHERE window_start<?').bind(cutoff),
  db.prepare('DELETE FROM calculation_usage WHERE window_start<?').bind(Math.floor(cutoff/60))
 ]);
}
const SHARED_IP_MAX_FAILURES=30;
async function issue(env,role,classId,account=null){
 // Una versión anterior del Worker solo reconoce cookies sin prefijo.
 const raw=(account?'m':'')+randomSession(),issued=now(),lifetime=role==='student'?4*3600:8*3600;
 const key=await digest(env.SIM_SESSION_SECRET,'session:'+raw);
 const db=env.SIM_AUTH_DB;
 if(account){
  await db.prepare('INSERT INTO managed_sessions (session_digest,account_id,issued_at,expires_at) VALUES (?,?,?,?)').bind(key,account.id,issued,issued+lifetime).run();
 }else{
  await db.prepare('INSERT INTO sessions (session_digest,role,class_id,issued_at,expires_at) VALUES (?,?,?,?,?)').bind(key,role,classId,issued,issued+lifetime).run();
 }
 if(Math.random()<0.05)await pruneExpired(db,issued).catch(()=>{});
 return {raw,lifetime};
}
function sameOrigin(request){
 const expected=new URL(request.url).origin;
 return request.headers.get('Origin')===expected &&
   (request.headers.get('Content-Type')||'').split(';')[0]==='application/json';
}
async function bodyJson(request,limit=2048){
 const text=await request.text();if(text.length>limit)throw Error('Datos demasiado extensos.');
 return JSON.parse(text);
}
export async function authorize(request,env,role='student'){
 if(!configured(env))return {ok:false,response:json({error:'Acceso a clases sin configurar; los motores permanecen cerrados.'},503)};
 try{
  const s=await sessionFor(request,env);
  if(!s)return {ok:false,response:json({error:'Acceso requerido. Ingresá un código de clase o credencial administrativa.'},401)};
  if((role==='admin'&&s.role!=='admin')||(role==='staff'&&!['admin','teacher'].includes(s.role)))return {ok:false,response:json({error:'Se requiere acceso de administrador.'},403)};
  return {ok:true,session:s};
 }catch{return {ok:false,response:json({error:'No se pudo verificar el acceso; no se enviará el cálculo.'},503)};}
}
const normalizeUsername=value=>typeof value==='string'?value.trim().toLowerCase():'';
const adminUsername=env=>normalizeUsername(env.SIM_ADMIN_USERNAME||'admin');
const validClassUsername=(username,env)=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(username)&&username.length>=3&&username.length<=32&&username!=='admin'&&username!==DEMO_USERNAME&&username!==adminUsername(env);
const classUsernameTaken=async(env,username,id)=>!!(await env.SIM_AUTH_DB.prepare(
 'SELECT id FROM classes WHERE username=? AND id<>? UNION ALL SELECT id FROM managed_accounts WHERE username=?'
).bind(username,id,username).first());
const staffClassFilter = 'EXISTS (SELECT 1 FROM teacher_classes tc WHERE tc.class_id=classes.id AND tc.teacher_id=?)';
const classScope = session=>session.role==='teacher'?{sql:' AND '+staffClassFilter,params:[session.teacher_id]}:{sql:'',params:[]};

async function managedAccountRoute(action,body,env,scope={sql:'',params:[]}){
 const db=env.SIM_AUTH_DB;
 const id=typeof body.id==='string'?body.id:'';
 const classId=typeof body.class_id==='string'?body.class_id:'';
 if(action==='list'){
  const [accounts,assignments]=await Promise.all([
   db.prepare('SELECT a.id,a.username,a.active,a.teacher_id,COALESCE(t.display_name,s.alias) AS name,s.class_id FROM managed_accounts a LEFT JOIN teachers t ON t.id=a.teacher_id LEFT JOIN students s ON s.id=a.student_id ORDER BY a.username').all(),
   db.prepare('SELECT teacher_id,class_id FROM teacher_classes').all(),
  ]);
  return json({accounts:accounts.results,assignments:assignments.results});
 }
 if(action==='disable'){
  const account=await db.prepare('UPDATE managed_accounts SET active=0 WHERE id=? RETURNING id').bind(id).first();
  return account?json({ok:true}):json({error:'Cuenta no encontrada.'},404);
 }
 if(action==='assign'||action==='unassign'){
  const teacher=await db.prepare('SELECT teacher_id FROM managed_accounts WHERE id=? AND active=1 AND teacher_id IS NOT NULL').bind(id).first();
  if(!teacher||!(await db.prepare('SELECT id FROM classes WHERE id=?').bind(classId).first()))return json({error:'Elegí un docente y una clase.'},422);
  const sql=action==='assign'?'INSERT OR IGNORE INTO teacher_classes (teacher_id,class_id) VALUES (?,?)':'DELETE FROM teacher_classes WHERE teacher_id=? AND class_id=?';
  await db.prepare(sql).bind(teacher.teacher_id,classId).run();
  return json({ok:true});
 }
 if(action!=='create')return json({error:'Operación no disponible.'},404);
 const role=body.role,username=normalizeUsername(body.username);
 const name=typeof body.name==='string'?body.name.trim().replace(/\s+/g,' '):'';
 if(!['teacher','student'].includes(role)||!validClassUsername(username,env)||!name||name.length>80)
  return json({error:'Elegí un rol e ingresá un nombre y un usuario de 3 a 32 caracteres.'},422);
 if(role==='student'&&(!/^[\p{L}\p{N} ._-]{2,40}$/u.test(name)||!classId))
  return json({error:'Elegí una clase e ingresá un alias de 2 a 40 caracteres.'},422);
 const cls=classId?await db.prepare('SELECT id,active,expires_at FROM classes WHERE id=?'+scope.sql).bind(classId,...scope.params).first():null;
 if(classId&&!cls)return json({error:'Clase no encontrada.'},404);
 if(role==='student'&&(!cls.active||cls.expires_at<=now()))return json({error:'El alumno necesita una clase vigente.'},422);
 if(await classUsernameTaken(env,username,''))return json({error:'Ese usuario ya está en uso.'},409);

 const accountId=crypto.randomUUID(),personId=crypto.randomUUID();
 const password=randomSession();
 const secret=await digest(env.SIM_SESSION_SECRET,'managed-secret:'+accountId+':'+password);
 const teacher=role==='teacher';
 const person=teacher
  ?db.prepare('INSERT INTO teachers (id,display_name) VALUES (?,?)').bind(personId,name)
  :db.prepare('INSERT INTO students (id,class_id,alias,alias_key,secret_digest,created_at) SELECT ?,classes.id,?,?,?,? FROM classes WHERE id=? AND active=1 AND expires_at>?'+scope.sql)
   .bind(personId,name,name.toLocaleLowerCase('es-AR'),await digest(env.SIM_SESSION_SECRET,'student-secret:'+personId+':'+randomSession()),now(),classId,now(),...scope.params);
 const account=db.prepare('INSERT INTO managed_accounts (id,username,secret_digest,teacher_id,student_id) VALUES (?,?,?,?,?)')
  .bind(accountId,username,secret,teacher?personId:null,teacher?null:personId);
 const statements=[person,account];
 if(teacher&&classId)statements.push(db.prepare('INSERT INTO teacher_classes (teacher_id,class_id) VALUES (?,?)').bind(personId,classId));
 try{
  await db.batch(statements);
 }catch(error){
  if(/foreign key constraint/i.test(String(error)))return json({error:'El curso ya no está disponible para dar de alta al alumno.'},409);
  if(/unique constraint|username already in use/i.test(String(error)))return json({error:'El usuario o el alias ya está en uso.'},409);
  throw error;
 }
 return json({id:accountId,username,password},201);
}

export async function authRoute(request,env){
 if(!configured(env))return json({error:'Acceso sin configurar. Contactá al administrador.'},503);
 const u=new URL(request.url),path=u.pathname;
 if(path==='/api/auth/me'&&request.method==='GET'){
  const s=await sessionFor(request,env);return json({authenticated:!!s,role:s?.role||null,class_name:s?.class_name||null,class_expires_at:s?.class_expires_at||null,expires_at:s?.expires_at||null,server_time:now(),...(s?.student_id?{student_name:s.student_name}:{}),...(s?.account_id?{managed_account:true}:{}),...(s?.teacher_id?{teacher_name:s.teacher_name}:{})});
 }
 if(!sameOrigin(request))return json({error:'Origen o formato de solicitud no autorizado.'},403);
 if(path==='/api/auth/logout'&&request.method==='POST'){
  const raw=cookie(request);
  if(raw&&!isDemoCookie(raw)){
   const sql=raw.startsWith('m')?'DELETE FROM managed_sessions WHERE session_digest=?':'DELETE FROM sessions WHERE session_digest=?';
   await env.SIM_AUTH_DB.prepare(sql).bind(await digest(env.SIM_SESSION_SECRET,'session:'+raw)).run();
  }
  return json({ok:true},200,{'Set-Cookie':clearCookie()});
 }
 if(!['POST'].includes(request.method))return json({error:'Operación no disponible.'},404);
 let body;try{body=await bodyJson(request,['/api/auth/groups/create','/api/auth/groups/update'].includes(path)?32000:2048);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();}catch{return json({error:'Solicitud JSON inválida.'},400);}
 if(path==='/api/auth/login'){
  const unified=body.role===undefined;
  const username=normalizeUsername(body.username);
  if(unified&&username===DEMO_USERNAME&&body.password===DEMO_PASSWORD){
   if(!demoEnabled(env))return json({error:'La demo no está disponible en este momento.'},403);
   const window=await demoWindow(request,env);
   if(window.expires<=now()+30)return json({error:'La hora de demo de esta conexión ya se usó. Podés volver a probar desde el '+demoRenewal(window.renews)+'. Para seguir trabajando, pedile un acceso de clase a tu docente.',retry_at:window.renews},429);
   const s=await issueDemo(env,window.expires);return json({ok:true,role:'demo',expires_at:window.expires},200,{'Set-Cookie':sessionCookie(s.raw,s.lifetime)});
  }
  const kind=(unified?username===adminUsername(env):body.role==='admin')?'admin':'student';
  // Alumnado: 5 fallos por IP y usuario (un error no bloquea a todo un colegio que comparte IP) y un tope amplio por IP.
  // Administración conserva el límite estricto por IP.
  const actor=await actorKey(request,env,kind==='admin'?kind:'student:'+username);
  const actorIp=kind==='admin'?null:await actorKey(request,env,'student');
  if(await limited(env.SIM_AUTH_DB,actor)||(actorIp&&await limited(env.SIM_AUTH_DB,actorIp,SHARED_IP_MAX_FAILURES)))return json({error:'Demasiados intentos. Probá nuevamente en 15 minutos.'},429);
  let role,classId=null,success=false,account=null;
  if(kind==='admin'){
   const provided=typeof body.password==='string'?body.password:'';
   // Comparación de digests de longitud idéntica; credencial larga solo en secreto Worker.
   const a=await digest(env.SIM_SESSION_SECRET,'admin:'+provided);
   const b=await digest(env.SIM_SESSION_SECRET,'admin:'+env.SIM_ADMIN_PASSWORD);
   success=a===b&&((!unified&&body.username===undefined)||username===adminUsername(env));role='admin';
  }else{
   const secret=unified?body.password:body.code;
   const code=typeof secret==='string'?secret.toUpperCase().replace(/[-\s]/g,''):'';
   role='student';
   if(unified&&validClassUsername(username,env)){
    const row=await env.SIM_AUTH_DB.prepare('SELECT a.id,a.active,a.secret_digest,a.teacher_id,a.student_id,s.class_id,c.active AS class_active,c.expires_at FROM managed_accounts a LEFT JOIN students s ON s.id=a.student_id LEFT JOIN classes c ON c.id=s.class_id WHERE a.username=?').bind(username).first();
    if(row){
     const supplied=typeof secret==='string'?secret:'';
     const candidate=await digest(env.SIM_SESSION_SECRET,'managed-secret:'+row.id+':'+supplied);
     if(row.active&&candidate===row.secret_digest&&(row.teacher_id||(row.class_active&&row.expires_at>now()))){
      account=row;role=row.teacher_id?'teacher':'student';classId=row.class_id;success=true;
     }
    }
   }
   if(!success&&/^[A-HJ-NP-Z2-9]{12}$/.test(code)){
    const row=await env.SIM_AUTH_DB.prepare('SELECT id,label,username FROM classes WHERE code_digest=? AND active=1 AND expires_at>?').bind(await digest(env.SIM_SESSION_SECRET,'code:'+code),now()).first();
    const input=unified?body.username:body.class;
    const identity=typeof input==='string'?input.trim().normalize('NFC').toLocaleLowerCase('es-AR'):'';
    const matches=row&&(unified&&row.username?identity===row.username:identity===row.id||identity===row.label.trim().normalize('NFC').toLocaleLowerCase('es-AR'));
    if(row&&(matches||(!unified&&body.class===undefined))){
     success=true;classId=row.id;
    }
   }
  }
  if(!success){await failed(env.SIM_AUTH_DB,actor);if(actorIp)await failed(env.SIM_AUTH_DB,actorIp);return json({error:'Credencial incorrecta o código vencido.'},401);}
  await ok(env.SIM_AUTH_DB,actor);
  const s=await issue(env,role,classId,account);return json({ok:true,role,expires_at:now()+s.lifetime},200,{'Set-Cookie':sessionCookie(s.raw,s.lifetime)});
 }
 if(path==='/api/auth/release-student'){
   const s=await sessionFor(request,env);
   if(!s||s.role!=='student'||!s.class_id||s.account_id)return json({error:'Se requiere acceso vigente a una clase.'},403);
   await env.SIM_AUTH_DB.prepare('UPDATE sessions SET student_id=NULL WHERE session_digest=? AND class_id=? AND role=?').bind(s.session_digest,s.class_id,'student').run();
   return json({ok:true});
 }
 if(path==='/api/auth/student-identity'){
   const s=await sessionFor(request,env);
   if(!s||s.role!=='student'||!s.class_id||s.account_id)return json({error:'Se requiere acceso vigente a una clase.'},403);
   const alias=typeof body.alias==='string'?body.alias.trim().replace(/\s+/g,' '):'';
   const password=typeof body.password==='string'?body.password:'';
   const action=body.action;
   if(!/^[\p{L}\p{N} ._-]{2,40}$/u.test(alias)||password.length<10||password.length>128||!['register','login'].includes(action))
     return json({error:'Usá un alias de 2 a 40 caracteres y una clave personal de al menos 10 caracteres.'},422);
   const key=alias.toLocaleLowerCase('es-AR');
   const actor=await actorKey(request,env,'student-account');
   const accountKey=await digest(env.SIM_SESSION_SECRET,'student-account:'+s.class_id+':'+key);
   if(await limited(env.SIM_AUTH_DB,actor)||await limited(env.SIM_AUTH_DB,accountKey))
     return json({error:'Demasiados intentos; probá nuevamente en 15 minutos.'},429);
   const row=await env.SIM_AUTH_DB.prepare('SELECT id,secret_digest,alias FROM students WHERE class_id=? AND alias_key=?').bind(s.class_id,key).first();
   let id;
   if(action==='register'){
     if(row)return json({error:'Ese alias ya está utilizado en esta clase. Ingresá con su clave o elegí otro.'},409);
     id=crypto.randomUUID();
     const secret=await digest(env.SIM_SESSION_SECRET,'student-secret:'+id+':'+password);
     const inserted=await env.SIM_AUTH_DB.prepare('INSERT OR IGNORE INTO students(id,class_id,alias,alias_key,secret_digest,created_at) VALUES(?,?,?,?,?,?)').bind(id,s.class_id,alias,key,secret,now()).run();
     if(!inserted.meta?.changes)return json({error:'Ese alias ya existe en esta clase.'},409);
   }else{
     const testDigest=await digest(env.SIM_SESSION_SECRET,'student-secret:'+(row?.id||'missing')+':'+password);
     if(!row||testDigest!==row.secret_digest){
       await failed(env.SIM_AUTH_DB,actor);await failed(env.SIM_AUTH_DB,accountKey);
       return json({error:'Alias o clave personal incorrectos.'},401);
     }
     id=row.id;
   }
   await ok(env.SIM_AUTH_DB,actor);await ok(env.SIM_AUTH_DB,accountKey);
   await env.SIM_AUTH_DB.prepare('UPDATE sessions SET student_id=? WHERE session_digest=? AND class_id=? AND role=?').bind(id,s.session_digest,s.class_id,'student').run();
   return json({ok:true,student_name:row?.alias||alias});
 }
 const s=await sessionFor(request,env);
 if(!s||!['admin','teacher'].includes(s.role))return json({error:'Se requiere acceso docente o administrativo.'},403);
 const db=env.SIM_AUTH_DB;
 if(path.startsWith('/api/auth/accounts/')){
  if(s.role!=='admin')return json({error:'Se requiere acceso de administrador.'},403);
  return managedAccountRoute(path.slice('/api/auth/accounts/'.length),body,env);
 }
 const scope=classScope(s);
 if(path==='/api/auth/students/create')return managedAccountRoute('create',{...body,role:'student'},env,scope);
 if(path==='/api/auth/groups/list'||path==='/api/auth/groups/create'||path==='/api/auth/groups/update'){
  const classId=typeof body.class_id==='string'?body.class_id:'';
  const cls=await db.prepare('SELECT id FROM classes WHERE id=?'+scope.sql).bind(classId,...scope.params).first();
  if(!cls)return json({error:'Clase no encontrada.'},404);
  if(path.endsWith('/list')){
   const [students,groups]=await db.batch([
    db.prepare('SELECT st.id,st.alias FROM students st JOIN classes ON classes.id=st.class_id WHERE classes.id=?'+scope.sql+' ORDER BY st.alias COLLATE NOCASE,st.id').bind(classId,...scope.params),
    db.prepare('SELECT t.id,t.label,st.alias,st.id AS student_id FROM teams t JOIN classes ON classes.id=t.class_id LEFT JOIN team_members tm ON tm.class_id=t.class_id AND tm.team_id=t.id LEFT JOIN students st ON st.class_id=tm.class_id AND st.id=tm.student_id WHERE classes.id=?'+scope.sql+' ORDER BY t.label COLLATE NOCASE,st.alias COLLATE NOCASE').bind(classId,...scope.params),
   ]);
   const byId=new Map();
   for(const row of groups.results){
    if(!byId.has(row.id))byId.set(row.id,{id:row.id,label:row.label,members:[],student_ids:[]});
    if(row.student_id!==null){
     byId.get(row.id).members.push(row.alias);
     byId.get(row.id).student_ids.push(row.student_id);
    }
   }
   return json({students:students.results,groups:[...byId.values()]});
  }
  const label=typeof body.label==='string'?body.label.trim():'';
  const members=body.student_ids;
  if(!label||label.length>80||!Array.isArray(members)||
     members.some(id=>typeof id!=='string'||!id||id.length>100)||new Set(members).size!==members.length)
   return json({error:'Ingresá un nombre y seleccioná integrantes distintos de este curso.'},422);
  const ids=JSON.stringify(members);
  if(path.endsWith('/update')){
   const groupId=typeof body.id==='string'?body.id:'';
   const eligible='SELECT t.id FROM teams t JOIN classes ON classes.id=t.class_id WHERE t.id=? AND classes.id=?'+scope.sql+
    ' AND (SELECT count(*) FROM students WHERE class_id=classes.id AND id IN (SELECT value FROM json_each(?)))=?';
   const args=[groupId,classId,...scope.params,ids,members.length];
   const [matched]=await db.batch([
    db.prepare(eligible).bind(...args),
    db.prepare('DELETE FROM team_members WHERE team_id IN ('+eligible+')').bind(...args),
    db.prepare('INSERT INTO team_members (class_id,team_id,student_id) SELECT ?,valid.id,j.value FROM ('+eligible+') valid CROSS JOIN json_each(?) j').bind(classId,...args,ids),
   ]);
   if(!matched.results?.length)return json({error:'El grupo o sus integrantes no pertenecen al curso seleccionado.'},409);
   return json({id:groupId});
  }
  const id=crypto.randomUUID();
  const [group]=await db.batch([
   db.prepare('INSERT OR IGNORE INTO teams (id,class_id,label) SELECT ?,classes.id,? FROM classes WHERE classes.id=?'+scope.sql+
    ' AND (SELECT count(*) FROM students WHERE class_id=classes.id AND id IN (SELECT value FROM json_each(?)))=? RETURNING id').bind(id,label,classId,...scope.params,ids,members.length),
   db.prepare('INSERT INTO team_members (class_id,team_id,student_id) SELECT t.class_id,t.id,j.value FROM teams t CROSS JOIN json_each(?) j WHERE t.id=? AND t.class_id=?').bind(ids,id,classId),
  ]);
  if(!group.results?.length)return json({error:'El nombre ya está en uso o cambió la lista de alumnos o el acceso a la clase.'},409);
  return json({id,label},201);
 }
 if(path==='/api/auth/create-class'||path==='/api/auth/update-class'){
  const editing=path.endsWith('update-class');
  const label=typeof body.label==='string'?body.label.trim():'';
  const username=normalizeUsername(body.username);
  if((editing||body.username!==undefined)&&!validClassUsername(username,env))return json({error:'Usá un usuario de 3 a 32 caracteres con letras sin acento, números o guiones. No puede coincidir con el de administración.'},422);
  const id=editing?(typeof body.id==='string'?body.id:''):crypto.randomUUID();
  if(username&&await classUsernameTaken(env,username,id))return json({error:'Ese usuario ya está en uso.'},409);
  if(editing){
   if(!label||label.length>80)return json({error:'Ingresá un nombre de clase de hasta 80 caracteres.'},422);
   const updated=await env.SIM_AUTH_DB.prepare('UPDATE OR IGNORE classes SET label=?,username=? WHERE id=?'+scope.sql+' RETURNING id').bind(label,username,id,...scope.params).first();
   if(!updated)return json({error:'La clase no existe o el usuario ya está en uso.'},409);
   return json({id,label,username});
  }
  const hours=Number(body.hours);
  if(!label||label.length>80||!Number.isInteger(hours)||hours<1||hours>720)return json({error:'Ingresá nombre de clase y duración de 1 a 720 horas.'},422);
  const code=randomClassCode(),created=now(),expires=created+hours*3600;
  const encrypted=await encryptClassCode(env,id,code);
  const create=db.prepare('INSERT OR IGNORE INTO classes(id,label,code_digest,active,created_at,expires_at,code_encrypted,username) VALUES(?,?,?,1,?,?,?,?) RETURNING id').bind(id,label,await digest(env.SIM_SESSION_SECRET,'code:'+code),created,expires,encrypted,username||null);
  let inserted;
  if(s.role==='teacher'){
   const [createdClass]=await db.batch([create,db.prepare('INSERT INTO teacher_classes (teacher_id,class_id) SELECT ?,id FROM classes WHERE id=?').bind(s.teacher_id,id)]);
   inserted=createdClass.results?.[0];
  }else inserted=await create.first();
  if(!inserted)return json({error:'No se pudo reservar el usuario de acceso.'},409);
  return json({id,label,username,code,expires_at:expires},201);
 }
 if(path==='/api/auth/renew-class'){
   const id=typeof body.id==='string'?body.id:'';
   const hours=Number(body.hours);
   if(!/^[a-f0-9-]{36}$/.test(id)||!Number.isInteger(hours)||hours<1||hours>720)return json({error:'Clase o duración inválida.'},422);
   const existing=await env.SIM_AUTH_DB.prepare('SELECT id,label FROM classes WHERE id=?'+scope.sql).bind(id,...scope.params).first();
   if(!existing)return json({error:'Clase no encontrada.'},404);
   const code=randomClassCode(),expires=now()+hours*3600,encrypted=await encryptClassCode(env,id,code);
   const renewed=await env.SIM_AUTH_DB.prepare('UPDATE classes SET active=1,expires_at=?,code_digest=?,code_encrypted=? WHERE id=?'+scope.sql+' RETURNING id').bind(expires,await digest(env.SIM_SESSION_SECRET,'code:'+code),encrypted,id,...scope.params).first();
   if(!renewed)return json({error:'Clase no encontrada.'},404);
   // No cambia el ID de clase: mantiene alumnos y proyectos asociados.
   return json({id,label:existing.label,code,expires_at:expires});
 }
 if(path==='/api/auth/disable-class'){
  if(typeof body.id!=='string')return json({error:'ID inválido.'},422);
  const changed=await db.prepare('UPDATE classes SET active=0 WHERE id=?'+scope.sql+' RETURNING id').bind(body.id,...scope.params).first();
  if(!changed)return json({error:'Clase no encontrada.'},404);
  return json({ok:true});
 }
 if(path==='/api/auth/list-classes'){
  const rows=await env.SIM_AUTH_DB.prepare('SELECT id,label,username,active,created_at,expires_at,code_encrypted,(SELECT label FROM subjects WHERE id=classes.subject_id) AS subject FROM classes WHERE 1=1'+scope.sql+' ORDER BY created_at DESC LIMIT 100').bind(...scope.params).all();
  const classes=await Promise.all((rows.results||[]).map(async row=>{
   const {code_encrypted,...entry}=row;
   const code=row.active===1&&row.expires_at>now()?await decryptClassCode(env,row.id,code_encrypted):null;
   return {...entry,code};
  }));
  return json({classes});
 }
 return json({error:'Operación de acceso no disponible.'},404);
}
// Cuotas por sesión y ventana; fila actualizada atómicamente con RETURNING.
export async function authorizeCalculation(env,session){
 if(session.role==='admin')return {ok:true};
 const window=Math.floor(now()/60);
 try{
  const row=await env.SIM_AUTH_DB.prepare(
   'INSERT INTO calculation_usage(session_digest,window_start,requests) VALUES(?,?,1) ON CONFLICT(session_digest,window_start) DO UPDATE SET requests=requests+1 RETURNING requests'
  ).bind(session.session_digest,window).first();
  const maxPerMinute=session.role==='demo'?DEMO_PER_MINUTE:12; // Cuota por alumno: protege los motores sin interrumpir la práctica habitual.
  if(!row||row.requests>maxPerMinute)return {ok:false,response:json({error:'Se alcanzó el máximo de '+maxPerMinute+' cálculos por minuto para esta sesión. Podés continuar en el próximo minuto.'},429)};
  if(session.role==='demo'){
   // Tope conjunto de todas las demos por hora (ventana en minutos del inicio de la hora): las clases nunca se quedan sin motor.
   const all=await env.SIM_AUTH_DB.prepare(
    'INSERT INTO calculation_usage(session_digest,window_start,requests) VALUES(?,?,1) ON CONFLICT(session_digest,window_start) DO UPDATE SET requests=requests+1 RETURNING requests'
   ).bind('demo:all',window-window%60).first();
   if(!all||all.requests>DEMO_PER_HOUR_ALL)return {ok:false,response:json({error:'La demo alcanzó su límite de cálculos de esta hora. Probá más tarde o pedí un acceso de clase.'},429)};
  }
  return {ok:true};
 }catch{
  return {ok:false,response:json({error:'No se pudo comprobar la cuota de cálculo.'},503)};
 }
}
export {configured};
