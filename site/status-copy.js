'use strict';
// Copia al portapapeles el estado visible de los motores para compartirlo (por ejemplo, en un chat de soporte).
// Solo copia texto que ya está en pantalla: no incluye claves, direcciones privadas ni registros del servidor.
globalThis.SimStatusCopy=(()=>{
  function header(title){
    const version=document.documentElement?.dataset?.portalVersion||'sin versión';
    let zone='hora local';try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone||zone;}catch{}
    return `SimProX ${version} · ${title}\nCopiado: ${new Date().toLocaleString('es-AR')} (${zone})\nSitio: ${location.host}`;
  }
  function rows(dl){
    if(!dl)return '';
    return [...dl.querySelectorAll('dt')].map(dt=>dt.textContent.trim()+': '+(dt.nextElementSibling?.textContent||'').trim()).join('\n');
  }
  function fallback(text,button){
    // Si el navegador bloquea el portapapeles, el texto queda seleccionado para copiar con Ctrl+C.
    let area=button.parentElement?.querySelector('.status-copy-fallback');
    if(!area){area=document.createElement('textarea');area.className='status-copy-fallback';area.readOnly=true;area.rows=8;area.setAttribute('aria-label','Texto del estado, listo para copiar');button.after(area);}
    area.value=text;area.focus();area.select();
    try{return document.execCommand('copy');}catch{return false;}
  }
  async function copy(text,button){
    const original=button.dataset.label||(button.dataset.label=button.textContent);
    let done=false;
    try{await navigator.clipboard.writeText(text);done=true;}catch{done=fallback(text,button);}
    button.textContent=done?'Copiado ✓':'Seleccioná el texto y copiá con Ctrl+C';
    clearTimeout(button._copyTimer);
    button._copyTimer=setTimeout(()=>{button.textContent=original;},done?2000:6000);
    return done;
  }
  return {header,rows,copy};
})();
