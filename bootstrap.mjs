import('./app.mjs').catch(error => {
  const message = document.querySelector('#main .empty');
  if (message) message.textContent = error?.code === 'local-config' ? error.message :
    'No se pudo iniciar project-appweb-storage. Comprueba la conexión y recarga la página.';
});