'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const form=el('group-create'),select=el('group-class'),label=el('group-label');
 const members=el('group-members'),list=el('group-list'),status=el('group-status');
 const roster=el('course-students');
 const submit=form.querySelector('button[type=submit]');
 const cancel=el('group-cancel'),studentForm=el('group-student-create');
 const studentSubmit=studentForm.querySelector('button[type=submit]');
 const studentOutput=el('group-student-out'),studentStatus=el('group-student-status');
 let request=0,editing=null;
 function finishEdit(){
  editing=null;label.value='';label.readOnly=false;submit.textContent='Crear grupo';cancel.hidden=true;
  for(const input of members.querySelectorAll('input'))input.checked=false;
 }
 cancel.onclick=finishEdit;
 el('group-student-hide').onclick=()=>{
  el('group-student-credential').textContent='';
  studentOutput.hidden=true;studentSubmit.disabled=!select.value;
 };
 studentForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!select.value||!studentOutput.hidden)return;
  studentSubmit.disabled=true;select.disabled=true;
  try{
   const data=await classApi('students/create',{class_id:select.value,name:el('group-student-name').value,username:el('group-student-username').value});
   el('group-student-credential').textContent=data.username+' · '+data.password;
   studentOutput.hidden=false;studentForm.reset();
   studentStatus.textContent='Alumno dado de alta. Ya podés asignarlo a un grupo.';
   await load();
  }catch(error){studentStatus.textContent=(globalThis.SimMessages?.fromError(error)??error.message);}
  finally{select.disabled=false;studentSubmit.disabled=!studentOutput.hidden||!select.value;}
 });
 async function load(){
  const generation=++request,id=select.value;
  submit.disabled=true;studentSubmit.disabled=!id||!studentOutput.hidden;
  finishEdit();
  roster.replaceChildren();
  members.replaceChildren();
  list.replaceChildren();
  status.textContent=id?'Cargando grupos…':'Elegí una clase.';
  if(!id)return;
  try{
   const data=await classApi('groups/list',{class_id:id});
   if(generation!==request)return;
   for(const student of data.students){
    const item=document.createElement('li');item.textContent=student.alias;roster.append(item);
    const field=document.createElement('label'),checkbox=document.createElement('input');
    field.style.display='block';
    checkbox.type='checkbox';checkbox.value=student.id;
    field.append(checkbox,' '+student.alias);
    members.append(field);
   }
   if(!data.students.length)roster.textContent='Todavía no hay alumnos en este curso.';
   for(const group of data.groups){
    const item=document.createElement('li');
    item.textContent=group.label+' · '+(group.members.join(', ')||'Sin integrantes')+' ';
    const edit=document.createElement('button');
    edit.type='button';edit.textContent='Editar integrantes';edit.className='portal-button';
    edit.onclick=()=>{
     editing=group.id;label.value=group.label;label.readOnly=true;
     const selected=new Set(group.student_ids);
     for(const input of members.querySelectorAll('input'))input.checked=selected.has(input.value);
     submit.textContent='Guardar integrantes';cancel.hidden=false;
     label.focus();
    };
    item.append(edit);
    list.append(item);
   }
   submit.disabled=false;
   status.textContent=!data.students.length?'Todavía no hay alumnos identificados en esta clase.':
     data.groups.length?'Grupos registrados: '+data.groups.length:'Todavía no hay grupos en esta clase.';
  }catch(error){if(generation===request)status.textContent=(globalThis.SimMessages?.fromError(error)??error.message);}
 }
 document.addEventListener('sim-class-list-updated',event=>{
  const previous=select.value;
  select.replaceChildren(new Option('Elegí una clase',''),...event.detail.map(c=>new Option(c.subject?c.subject+' · '+c.label:c.label+(c.username?' · '+c.username:''),c.id)));
  select.value=event.detail.some(c=>c.id===previous)?previous:'';
  void load();
 });
 document.addEventListener('sim-open-course',event=>{
  const course=event.detail;
  select.value=course.id;
  el('course-title').textContent=course.subject?course.subject+' · '+course.label:course.label;
  void load();
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const ids=[...members.querySelectorAll('input:checked')].map(input=>input.value);
  const classId=select.value;
  select.disabled=true;submit.disabled=true;
  try{
   await classApi(editing?'groups/update':'groups/create',{id:editing,class_id:classId,label:label.value,student_ids:ids});
   label.value='';
   await load();
  }catch(error){status.textContent=(globalThis.SimMessages?.fromError(error)??error.message);submit.disabled=false;}
  finally{select.disabled=false;}
 });
})();
