'use strict';
// Copia al portapapeles el estado visible de los motores para compartirlo (por ejemplo, en un chat de soporte).
// Solo copia texto que ya está en pantalla: no incluye claves, direcciones privadas ni registros del servidor.
globalThis.SimStatusCopy=(()=>{
  const CHECK='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function header(title){
    const version=document.documentElement?.dataset?.portalVersion||'sin versión';
    let zone='hora local';try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone||zone;}catch{}
    return `SimProX ${version} · ${title}\nCopiado: ${new Date().toLocaleString('es-AR')} (${zone})\nSitio: ${location.host}`;
  }
  function rows(dl){
    if(!dl)return '';
    return [...dl.querySelectorAll('dt')].map(dt=>dt.textContent.trim()+': '+(dt.nextElementSibling?.textContent||'').trim()).join('\n');
  }
  const isIcon=button=>Boolean(button.classList?.contains('dialog-copy'));
  function fallback(text,button){
    // Si el navegador bloquea el portapapeles, el texto queda seleccionado para copiar con Ctrl+C.
    const host=isIcon(button)?(button.closest?.('dialog')?.querySelector('.dialog-body')||button.parentElement):button.parentElement;
    let area=host?.querySelector('.status-copy-fallback');
    if(!area){area=document.createElement('textarea');area.className='status-copy-fallback';area.readOnly=true;area.rows=8;area.setAttribute('aria-label','Texto del estado, listo para copiar');if(isIcon(button)&&host?.prepend)host.prepend(area);else button.after(area);}
    area.value=text;area.focus();area.select();
    try{return document.execCommand('copy');}catch{return false;}
  }
  async function copy(text,button){
    const icon=isIcon(button);
    if(button.dataset.original===undefined)button.dataset.original=icon?button.innerHTML:button.textContent;
    if(icon&&button.dataset.title===undefined)button.dataset.title=button.title||'';
    let done=false;
    try{await navigator.clipboard.writeText(text);done=true;}catch{done=fallback(text,button);}
    if(icon){button.innerHTML=done?CHECK:button.dataset.original;button.title=done?'Copiado':'No se pudo copiar: seleccioná el texto y copiá con Ctrl+C';}
    else button.textContent=done?'Copiado ✓':'Seleccioná el texto y copiá con Ctrl+C';
    clearTimeout(button._copyTimer);
    button._copyTimer=setTimeout(()=>{if(icon){button.innerHTML=button.dataset.original;button.title=button.dataset.title;}else button.textContent=button.dataset.original;},done?1800:6000);
    return done;
  }
  return {header,rows,copy};
})();
