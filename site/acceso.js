(()=>{
 'use strict';
 if(typeof window!=='undefined')window.SimproxTheme?.init();
 const wordmark=document.querySelector('.access-wordmark');
 const logo=wordmark.querySelector('img');
 const showOnline=()=>wordmark.classList.add('access-wordmark-ready');
 if(logo.complete)showOnline();
 else {
  logo.addEventListener('load',showOnline,{once:true});
  logo.addEventListener('error',showOnline,{once:true});
 }

 const el=id=>document.getElementById(id),form=el('access-form'),identity=el('access-identity'),password=el('access-password'),message=el('access-message'),submit=el('access-submit');
 const params=new URLSearchParams(location.search);
 const pages=new Map([['/','abrir el simulador'],['/index.html','abrir el simulador'],['/ejemplos.html','ver los ejemplos'],['/ayuda.html','ver la guía de uso'],['/catalogo.html','consultar el catálogo'],['/adaptacion.html','consultar la guía de adaptación']]);
 const requested=params.get('next'),next=pages.has(requested)?requested:null;
 const destination=role=>next||(['admin','teacher'].includes(role)?'/admin.html':'/');
 if(next){el('access-notice').textContent='Iniciá sesión para '+pages.get(next)+'. Después de ingresar, volverás a esa página.';el('access-notice').hidden=false;}

 form.addEventListener('submit',async event=>{
  event.preventDefault();submit.disabled=true;message.textContent='Verificando acceso…';
  try{
   const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({username:identity.value,password:password.value})});
   const data=await response.json();if(!response.ok)throw Error(data.error||'No se pudo ingresar.');
   password.value='';location.assign(destination(data.role));
  }catch(error){message.textContent=error.message;submit.disabled=false;}
 });
 el('access-switch').addEventListener('click',async()=>{
  el('access-switch').disabled=true;
  try{const r=await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:'{}'});if(!r.ok)throw Error('No se pudo cerrar la sesión.');location.replace('/acceso.html'+(next?'?next='+encodeURIComponent(next):''));}
  catch(error){message.textContent=error.message;el('access-switch').disabled=false;}
 });
 fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
  if(!data?.authenticated)return;
  el('access-current-label').textContent=data.role==='admin'?'Sesión abierta: Administrador':'Sesión abierta: '+(data.teacher_name||data.student_name||data.class_name||'Alumno');
  el('access-continue').href=destination(data.role);el('access-current').hidden=false;
 }).catch(()=>{});
})();
