'use strict';
(async()=>{
 const el=id=>document.getElementById(id);
 const response=await fetch('/api/auth/me',{cache:'no-store'});
 if(!response.ok)return;
 const session=await response.json();
 if(session.role==='teacher'){
  document.querySelector('.admin-current-area').textContent='Mis clases';
  document.title='Mis clases · SimProX';
 }
 if(session.role!=='admin')return;

 el('admin-services').hidden=false;
 document.dispatchEvent(new Event('sim-admin-services-ready'));
 const panel=el('managed-accounts'),form=el('account-create'),roles=el('account-role');
 const classSelect=el('account-class'),status=el('account-status'),output=el('account-credentials');
 const list=el('account-list'),teacherSelect=el('assignment-teacher'),assignmentClass=el('assignment-class');
 let classes=[];
 const option=(value,label)=>new Option(label,value);
 function populate(select,entries,placeholder){
  const selected=select.value;
  select.replaceChildren(option('',placeholder),...entries.map(([id,label])=>option(id,label)));
  if(entries.some(([id])=>id===selected))select.value=selected;
 }
 function updateClassOptions(){
  const student=roles.value==='student';
  el('account-name').maxLength=student?40:80;
  const choices=classes.filter(c=>!student||(c.active===1&&c.expires_at>Date.now()/1000));
  classSelect.required=student;
  populate(classSelect,choices.map(c=>[c.id,c.label]),student?'Elegí una clase vigente':'Sin asignación inicial');
 }
 async function refresh(){
  const [data,roster]=await Promise.all([classApi('accounts/list'),classApi('list-classes')]);
  classes=roster.classes;
  updateClassOptions();
  const classNames=new Map(classes.map(c=>[c.id,c.label]));
  populate(teacherSelect,data.accounts.filter(a=>a.teacher_id&&a.active).map(a=>[a.id,a.name+' · '+a.username]),'Elegí un docente');
  populate(assignmentClass,classes.map(c=>[c.id,c.label]),'Elegí una clase');
  list.replaceChildren();
  for(const account of data.accounts){
   const row=document.createElement('tr');
   const assigned=account.teacher_id
    ?data.assignments.filter(a=>a.teacher_id===account.teacher_id).map(a=>classNames.get(a.class_id)||a.class_id)
    :[classNames.get(account.class_id)||account.class_id];
   for(const label of [account.name+' · '+account.username,account.teacher_id?'Docente':'Alumno',assigned.join(', ')||'—',account.active?'Activa':'Desactivada']){
    row.insertCell().textContent=label;
   }
   const action=row.insertCell();
   if(account.active){
    const button=document.createElement('button');
    button.type='button';button.className='portal-button';button.textContent='Desactivar';
    button.onclick=async()=>{
     if(!confirm('¿Desactivar la cuenta '+account.username+'? Su sesión dejará de ser válida.'))return;
     button.disabled=true;
     try{await classApi('accounts/disable',{id:account.id});await refresh();status.textContent='Cuenta desactivada.';}
     catch(error){status.textContent=error.message;button.disabled=false;}
    };
    action.append(button);
   }
   list.append(row);
  }
 }
 roles.addEventListener('change',updateClassOptions);
 document.addEventListener('sim-class-list-updated',()=>refresh().catch(error=>{status.textContent=error.message;}));
 function hideCredential(){output.hidden=true;el('account-credential-value').textContent='';}
 el('account-hide').onclick=hideCredential;
 el('account-copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(el('account-credential-value').textContent);status.textContent='Credencial copiada.';}
  catch{status.textContent='Seleccioná y copiá la credencial manualmente.';}
 };
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!output.hidden){status.textContent='Copiá y ocultá la credencial anterior antes de crear otra cuenta.';return;}
  const button=event.submitter;
  button.disabled=true;
  try{
   const data=await classApi('accounts/create',{role:roles.value,name:el('account-name').value,username:el('account-username').value,class_id:classSelect.value});
   el('account-credential-value').textContent='Usuario: '+data.username+' · Clave: '+data.password;
   output.hidden=false;form.reset();
   status.textContent='Cuenta creada.';
   await refresh();
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
 });
 el('account-assignment').addEventListener('submit',async event=>{
  event.preventDefault();
  const button=event.submitter;
  button.disabled=true;
  try{
   await classApi('accounts/'+button.name,{id:teacherSelect.value,class_id:assignmentClass.value});
   await refresh();
   status.textContent=button.name==='assign'?'Clase asignada.':'Asignación retirada.';
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
 });
 panel.hidden=false;
 await refresh();
})().catch(error=>{document.getElementById('account-status').textContent=error.message;});
