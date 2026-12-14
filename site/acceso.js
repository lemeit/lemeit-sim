(()=>{
 'use strict';
 const el=id=>document.getElementById(id),form=el('access-form'),identity=el('access-identity'),password=el('access-password'),message=el('access-message'),submit=el('access-submit');
 const params=new URLSearchParams(location.search);
 const pages=new Map([['/online','abrir el simulador'],['/index.html','abrir el simulador'],['/ejemplos.html','ver los ejemplos'],['/ayuda.html','ver la guía de uso'],['/catalogo.html','consultar el catálogo'],['/adaptacion.html','consultar la guía de adaptación']]);
 const requested=params.get('next')==='/'?'/online':params.get('next'),next=pages.has(requested)?requested:null;
 const destination=role=>role==='demo'?'/online':next||(['admin','teacher'].includes(role)?'/admin.html':'/online');
 if(next){el('access-notice').textContent='Iniciá sesión para '+pages.get(next)+'. Después de ingresar, volverás a esa página.';el('access-notice').hidden=false;}

 async function login(username,secret){
  submit.disabled=true;el('access-demo-button').disabled=true;message.textContent='Verificando acceso…';
  try{
   const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({username,password:secret})});
   const data=await response.json();if(!response.ok)throw Error(data.error||'No se pudo ingresar.');
   password.value='';location.assign(destination(data.role));
  }catch(error){message.textContent=(globalThis.SimMessages?.fromError(error)??error.message);submit.disabled=false;el('access-demo-button').disabled=false;}
 }
 form.addEventListener('submit',async event=>{event.preventDefault();await login(identity.value,password.value);});
 // Acceso de demo público: la clave está a la vista en esta página.
 const demo=()=>{identity.value='demo';password.value='simprox';void login('demo','simprox');};
 el('access-demo-button').addEventListener('click',demo);
 el('access-switch').addEventListener('click',async()=>{
  el('access-switch').disabled=true;
  try{const r=await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:'{}'});if(!r.ok)throw Error('No se pudo cerrar la sesión.');location.replace('/acceso.html'+(next?'?next='+encodeURIComponent(next):''));}
  catch(error){message.textContent=(globalThis.SimMessages?.fromError(error)??error.message);el('access-switch').disabled=false;}
 });
 fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
  if(!data?.authenticated){if(params.get('demo')==='1')demo();return;}
  el('access-current-label').textContent=data.role==='admin'?'Sesión abierta: Administrador':data.role==='demo'?'Sesión abierta: Demo':'Sesión abierta: '+(data.teacher_name||data.student_name||data.class_name||'Alumno');
  el('access-continue').href=destination(data.role);el('access-current').hidden=false;
 }).catch(()=>{});
})();
