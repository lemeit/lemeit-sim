for (const button of document.querySelectorAll('[data-copy-command]')) {
  const code = document.getElementById(button.dataset.copyCommand);
  const status = button.parentElement.querySelector('[role="status"]');

  button.addEventListener('click', async () => {
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(code.textContent);
      status.textContent = 'Copiado';
    } catch {
      status.textContent = 'Seleccioná el texto para copiarlo manualmente.';
    }
  });
}
