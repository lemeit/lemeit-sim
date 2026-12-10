(function(){
  // Aviso breve al descargar o exportar archivos (guía y editor): el navegador o Desktop guardan en Descargas sin mostrar nada.
  // Toda descarga debe pasar por un <a download> dentro del documento para que este aviso la detecte.
  var box=document.createElement('p');
  box.className='download-notice';
  box.setAttribute('role','status');
  box.setAttribute('aria-live','polite');
  var popover=typeof box.showPopover==='function';
  if(popover)box.setAttribute('popover','manual');else box.hidden=true;
  var timer=0;
  function fileName(link){
    var name=link.getAttribute('download')||'';
    if(!name){try{name=decodeURIComponent(new URL(link.href,location.href).pathname.split('/').pop());}catch(e){name='';}}
    return name||'el archivo';
  }
  function hide(){
    if(popover){try{if(box.matches(':popover-open'))box.hidePopover();}catch(e){}}
    else box.hidden=true;
  }
  function show(text){
    box.textContent=text;
    clearTimeout(timer);
    if(popover){hide();try{box.showPopover();}catch(e){}}// capa superior: queda por encima de los diálogos modales
    else box.hidden=false;
    timer=setTimeout(hide,7000);
  }
  document.addEventListener('click',function(event){
    var link=event.target&&event.target.closest?event.target.closest('a[download]'):null;
    if(!link)return;
    show('Descarga solicitada: '+fileName(link)+'. Buscala en la carpeta Descargas de tu equipo.');
  });
  function mount(){document.body.appendChild(box);}
  if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount);
})();
