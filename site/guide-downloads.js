(function(){
  // Aviso breve al descargar archivos desde la guía: el navegador o Desktop guardan en Descargas sin mostrar nada.
  var box=document.createElement('p');
  box.className='guide-download-notice';
  box.setAttribute('role','status');
  box.setAttribute('aria-live','polite');
  box.hidden=true;
  var timer=0;
  function fileName(link){
    var name=link.getAttribute('download')||'';
    if(!name){try{name=decodeURIComponent(new URL(link.href,location.href).pathname.split('/').pop());}catch(e){name='';}}
    return name||'el archivo';
  }
  function show(text){
    box.textContent=text;
    box.hidden=false;
    clearTimeout(timer);
    timer=setTimeout(function(){box.hidden=true;},7000);
  }
  document.addEventListener('click',function(event){
    var link=event.target&&event.target.closest?event.target.closest('a[download]'):null;
    if(!link)return;
    show('Descarga solicitada: '+fileName(link)+'. Buscala en la carpeta Descargas de tu equipo.');
  });
  function mount(){document.body.appendChild(box);}
  if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount);
})();
