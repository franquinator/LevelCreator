




async function boot() {
  const editor = createEditor();
  window.editor = editor; // acceso para depuración desde la consola
  const renderer = await window.createRenderer(editor);
  editor.renderer = renderer;

  initUI(editor);

  // Try restore autosave
  const restored = await loadAutosave(editor);
  if (restored) {
    editor.setStatus('Proyecto restaurado desde guardado automático.');
  } else {
    editor.setStatus('Listo. Carga un tileset PNG y empieza a dibujar.');
  }

  editor.refreshAll();
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('status-left');
  if (el) el.textContent = 'Error al iniciar: ' + err.message;
});
