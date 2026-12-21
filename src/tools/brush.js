function initBrushTool(editor) {
  const renderer = editor.renderer;
  const canvas = renderer.app.canvas;

  let painting = false;
  let rectStart = null;
  let lastTile = null;

  function getTileFromEvent(e) {
    const w = renderer.screenToWorld(e.clientX, e.clientY);
    return renderer.worldToTile(w.x, w.y);
  }

  function pickTileAt(tile) {
    if (!editor.inBounds(tile.x, tile.y)) return;
    const layer = editor.activeLayer;
    if (!layer) return;
    const val = editor.getTileFromLayer(layer, tile.x, tile.y);
    if (val >= 0) {
      editor.selectedTile = val;
      editor.setStatus(`Tile seleccionado: ${val}`);
      if (editor.ui) editor.ui.refreshTilesetSelection();
    }
  }

  function activeRulePaint() {
    return (typeof editor.getPaintRuleTile === 'function') ? editor.getPaintRuleTile() : null;
  }

  function paintAt(tile) {
    const layer = editor.activeLayer;
    if (!layer || layer.locked) {
      editor.setStatus('La capa activa está bloqueada.');
      return;
    }
    if (!editor.inBounds(tile.x, tile.y)) return;
    const rt = activeRulePaint();
    if (editor.currentTool === 'eraser') {
      if (rt) editor.strokeRuleErasePoints(layer.name, [{ x: tile.x, y: tile.y }]);
      else {
        const changed = editor.strokeCell(layer.name, tile.x, tile.y, -1);
        if (changed) renderer.renderLayer(layer);
      }
      return;
    }

    if (rt) {
      editor.strokeRulePoints(layer.name, [{ x: tile.x, y: tile.y }]);
      return;
    }

    const changed = editor.strokeCell(layer.name, tile.x, tile.y, editor.selectedTile);
    if (changed) renderer.renderLayer(layer);
  }

  function floodFill(startTile) {
    const layer = editor.activeLayer;
    if (!layer || layer.locked) { editor.setStatus('La capa activa está bloqueada.'); return; }
    if (!editor.inBounds(startTile.x, startTile.y)) return;
    const target = editor.getTileFromLayer(layer, startTile.x, startTile.y);
    const replacement = editor.currentTool === 'eraser' ? -1 : editor.selectedTile;
    const rt = activeRulePaint();

    // For normal fill, no-op when same target. For rule fill, still allow (re-resolve).
    if (!rt && target === replacement) return;

    const w = editor.mapWidth;
    const h = editor.mapHeight;
    const stack = [[startTile.x, startTile.y]];
    const visited = new Uint8Array(w * h);
    const points = [];

    while (stack.length) {
      const [x, y] = stack.pop();
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = y * w + x;
      if (visited[i]) continue;
      visited[i] = 1;
      if (layer.data[i] !== target) continue;
      points.push({ x, y });
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      if (points.length > w * h) break;
    }

    if (points.length === 0) return;

    if (rt) {
      const changes = (editor.currentTool === 'eraser')
        ? buildRuleTileEraseChanges(editor, layer.name, points)
        : buildRuleTilePaintChanges(editor, layer.name, points, rt.id);
      if (editor.paintCells(changes, layer.name)) editor.setStatus(`Relleno (Rule Tile): ${points.length} tiles.`);
      return;
    }

    const cells = points.map(p => ({ layer: layer.name, x: p.x, y: p.y, value: replacement }));
    if (cells.length > 0) {
      editor.paintCells(cells);
      editor.setStatus(`Relleno: ${cells.length} tiles.`);
    }
  }

  function applyRect(x0, y0, x1, y1) {
    const layer = editor.activeLayer;
    if (!layer || layer.locked) { editor.setStatus('La capa activa está bloqueada.'); return; }
    const minX = Math.max(0, Math.min(x0, x1));
    const maxX = Math.min(editor.mapWidth - 1, Math.max(x0, x1));
    const minY = Math.max(0, Math.min(y0, y1));
    const maxY = Math.min(editor.mapHeight - 1, Math.max(y0, y1));
    const points = [];
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) points.push({ x, y });
    }

    const rt = activeRulePaint();
    if (rt) {
      const changes = buildRuleTilePaintChanges(editor, layer.name, points, rt.id);
      editor.paintCells(changes, layer.name);
      return;
    }

    const value = editor.currentTool === 'eraser' ? -1 : editor.selectedTile;
    const cells = points.map(p => ({ layer: layer.name, x: p.x, y: p.y, value }));
    editor.paintCells(cells);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (renderer.isPanning || renderer.spaceDown) return;
    if (e.button === 1) return; // middle handled by renderer

    const tile = getTileFromEvent(e);
    lastTile = tile;

    // Eyedropper (right click or alt or tool)
    if (e.button === 2 || e.altKey || editor.currentTool === 'eyedropper') {
      pickTileAt(tile);
      e.preventDefault();
      return;
    }

    if (e.button !== 0) return;

    if (editor.currentTool === 'brush' || editor.currentTool === 'eraser') {
      painting = true;
      editor.beginStroke();
      paintAt(tile);
      canvas.setPointerCapture(e.pointerId);
    } else if (editor.currentTool === 'rect') {
      rectStart = tile;
      canvas.setPointerCapture(e.pointerId);
    } else if (editor.currentTool === 'fill') {
      floodFill(tile);
    } else if (editor.currentTool === 'room') {
      // handled by room tool
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const tile = getTileFromEvent(e);
    if (renderer.isPanning) return;

    if (painting && (editor.currentTool === 'brush' || editor.currentTool === 'eraser')) {
      if (!lastTile || tile.x !== lastTile.x || tile.y !== lastTile.y) {
        paintAt(tile);
        lastTile = tile;
      }
      renderer.clearOverlay();
      renderer.drawHover(tile.x, tile.y);
      return;
    }

    if (rectStart && editor.currentTool === 'rect') {
      renderer.drawRectPreview(rectStart.x, rectStart.y, tile.x, tile.y, 0xffeb3b, 0.12);
      return;
    }

    // default hover
    if (editor.currentTool !== 'room' && editor.currentTool !== 'room-empty') {
      renderer.drawHover(tile.x, tile.y);
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (painting) {
      painting = false;
      editor.endStroke();
      editor.renderer.renderMap(); // ensure final state
    }
    if (rectStart && editor.currentTool === 'rect') {
      const end = getTileFromEvent(e);
      applyRect(rectStart.x, rectStart.y, end.x, end.y);
      rectStart = null;
      renderer.clearOverlay();
    }
  });

  // expose for room tool to know if panning
  return { getTileFromEvent };
}

window.initBrushTool = initBrushTool;
