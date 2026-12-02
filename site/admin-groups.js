'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const form=el('group-create'),select=el('group-class'),label=el('group-label');
 const members=el('group-members'),list=el('group-list'),status=el('group-status');
 const submit=form.querySelector('button[type=submit]');
 let request=0;
 async function load(){
  const generation=++request,id=select.value;
  submit.disabled=true;
  members.replaceChildren();
  list.replaceChildren();
  status.textContent=id?'Cargando grupos…':'Elegí una clase.';
  if(!id)return;
  try{
   const data=await classApi('groups/list',{class_id:id});
   if(generation!==request)return;
   for(const student of data.students){
    const field=document.createElement('label'),checkbox=document.createElement('input');
    field.style.display='block';
    checkbox.type='checkbox';checkbox.value=student.id;
    field.append(checkbox,' '+student.alias);
    members.append(field);
   }
   for(const group of data.groups){
    const item=document.createElement('li');
    item.textContent=group.label+' · '+group.members.join(', ');
    list.append(item);
   }
   submit.disabled=!data.students.length;
   status.textContent=!data.students.length?'Todavía no hay alumnos identificados en esta clase.':
     data.groups.length?'Grupos registrados: '+data.groups.length:'Todavía no hay grupos en esta clase.';
  }catch(error){if(generation===request)status.textContent=error.message;}
 }
 document.addEventListener('sim-class-list-updated',event=>{
  const previous=select.value;
  select.replaceChildren(new Option('Elegí una clase',''),...event.detail.map(c=>new Option(c.label+(c.username?' · '+c.username:''),c.id)));
  select.value=event.detail.some(c=>c.id===previous)?previous:'';
  void load();
 });
 select.addEventListener('change',load);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const ids=[...members.querySelectorAll('input:checked')].map(input=>input.value);
  if(!ids.length){status.textContent='Seleccioná al menos un alumno.';return;}
  const classId=select.value;
  select.disabled=true;submit.disabled=true;
  try{
   await classApi('groups/create',{class_id:classId,label:label.value,student_ids:ids});
   label.value='';
   await load();
  }catch(error){status.textContent=error.message;submit.disabled=false;}
  finally{select.disabled=false;}
 });
})();
