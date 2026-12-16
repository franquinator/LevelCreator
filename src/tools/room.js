

function initRoomTool(editor) {
  const renderer = editor.renderer;
  const canvas = renderer.app.canvas;

  let start = null;
  let dragging = false;

  function getTileFromEvent(e) {
    const w = renderer.screenToWorld(e.clientX, e.clientY);
    return renderer.worldToTile(w.x, w.y);
  }

  function normalizeRect(a, b) {
    const x0 = Math.min(a.x, b.x);
    const y0 = Math.min(a.y, b.y);
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    return { x: x0, y: y0, w: (x1 - x0 + 1), h: (y1 - y0 + 1) };
  }

  function clampRect(r) {
    const x = Math.max(0, Math.min(editor.mapWidth - 1, r.x));
    const y = Math.max(0, Math.min(editor.mapHeight - 1, r.y));
    const maxW = editor.mapWidth - x;
    const maxH = editor.mapHeight - y;
    const w = Math.max(1, Math.min(r.w, maxW));
    const h = Math.max(1, Math.min(r.h, maxH));
    return { x, y, w, h };
  }

  function createRoomFromRect(rect) {
    rect = clampRect(rect);
    if (rect.w < 3 || rect.h < 3) {
      editor.setStatus('La habitación debe ser de al menos 3x3 tiles (bordes = paredes, interior = suelo).');
      return;
    }

    // El suelo se toma del estado del editor (sincronizado al seleccionar un tile
    // o al escribir en el campo). Fallback al tile seleccionado.
    let floorTile = (typeof editor.roomFloorTile === 'number') ? editor.roomFloorTile : -1;
    if (floorTile < 0 && editor.selectedTile >= 0) floorTile = editor.selectedTile;
    if (floorTile < 0) floorTile = 0;

    const room = {
      id: editor.nextRoomId(),
      name: `Habitación ${editor.rooms.length + 1}`,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      floorTile,
      wallPreset: 'default',
    };

    const placement = buildRoomPlacement(editor, room);
    // Dedupe by layer+index (last write wins) to avoid conflicts
    const desired = new Map();
    for (const c of placement) {
      const layer = editor.getLayerByName(c.layer);
      if (!layer || !editor.inBounds(c.x, c.y)) continue;
      const i = editor.idx(c.x, c.y);
      desired.set(layer.name + '|' + i, { layer: layer.name, index: i, after: c.value });
    }
    // apply as a single undoable command that also adds/removes the room
    const changes = [];
    for (const cell of desired.values()) {
      const layer = editor.getLayerByName(cell.layer);
      if (!layer) continue;
      const before = layer.data[cell.index];
      const after = cell.after;
      if (before === after) continue;
      changes.push({ layer: cell.layer, index: cell.index, before, after });
    }

    const doApply = () => {
      for (const ch of changes) { const l = editor.getLayerByName(ch.layer); if (l) l.data[ch.index] = ch.after; }
      if (!editor.rooms.find(r => r.id === room.id)) editor.rooms.push(room);
    };
    const undoApply = () => {
      for (const ch of changes) { const l = editor.getLayerByName(ch.layer); if (l) l.data[ch.index] = ch.before; }
      const idx = editor.rooms.findIndex(r => r.id === room.id);
      if (idx >= 0) editor.rooms.splice(idx, 1);
    };

    doApply();
    editor.history.push({ type: 'room', do: doApply, undo: undoApply });
    editor.markDirty();
    editor.refreshAll();
    const floorDesc = room.floorTile >= 0 ? ` (suelo tile ${room.floorTile})` : ' (sin suelo: selecciona un tile)';
    editor.setStatus(`Habitación creada: ${room.name} (${room.w}x${room.h})${floorDesc}`);
    if (editor.ui) editor.ui.selectRoom(room.id);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (editor.currentTool !== 'room') return;
    if (renderer.isPanning || renderer.spaceDown) return;
    if (e.button !== 0) return;
    start = getTileFromEvent(e);
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || editor.currentTool !== 'room' || !start) return;
    const cur = getTileFromEvent(e);
    const r = normalizeRect(start, cur);
    renderer.drawRectPreview(r.x, r.y, r.x + r.w - 1, r.y + r.h - 1, 0x6fd38a, 0.12);
  });

  window.addEventListener('pointerup', (e) => {
    if (!dragging || editor.currentTool !== 'room' || !start) return;
    dragging = false;
    const end = getTileFromEvent(e);
    const r = normalizeRect(start, end);
    start = null;
    renderer.clearOverlay();
    if (editor.inBounds(r.x, r.y)) {
      createRoomFromRect(r);
    }
  });
}

window.initRoomTool = initRoomTool;