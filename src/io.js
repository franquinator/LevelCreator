const AUTOSAVE_KEY = 'creador_niveles_autosave_v1';

function readUIState() {
  const get = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
  const checked = (id) => { const el = document.getElementById(id); return el ? !!el.checked : false; };
  return {
    preset: get('autotile-preset-select') || 'default',
    floorTileInput: get('room-floor-tile'),
    showTileIds: checked('chk-tile-ids'),
    showGrid: checked('chk-grid'),
    showRooms: checked('chk-rooms'),
    refLockAspect: checked('ref-lock-aspect'),
    objectSnap: checked('object-snap'),
    showObjectCollision: checked('object-collision-visible'),
    tool: (document.querySelector('.tool-btn.active') || {}).dataset?.tool || 'brush',
    selectedTile: null,
  };
}

function serializeObjects(editor) {
  const src = editor.objects || {};
  const catalog = (Array.isArray(src.catalog) ? src.catalog : []).map(o => ({
    id: String(o.id || ''),
    name: String(o.name || 'Objeto'),
    category: String(o.category || 'General'),
    dataUrl: o.dataUrl || null,
    width: Number(o.width) || 0,
    height: Number(o.height) || 0,
    collisionBox: editor.normalizeCollisionBox ? editor.normalizeCollisionBox(o) : (o.collisionBox || null),
  }));
  const instances = (Array.isArray(src.instances) ? src.instances : []).map(it => ({
    id: String(it.id || ''),
    defId: String(it.defId || ''),
    x: Number(it.x) || 0,
    y: Number(it.y) || 0,
    scale: Number.isFinite(it.scale) ? it.scale : 1,
    rotation: Number.isFinite(it.rotation) ? it.rotation : 0,
    opacity: Number.isFinite(it.opacity) ? it.opacity : 1,
    zIndex: Number.isFinite(it.zIndex) ? it.zIndex : Number(it.y) || 0,
  }));
  return { catalog, instances, snapToGrid: !!editor.objectSnap };
}

function objectIdSeq(items, prefix) {
  let max = 0;
  for (const item of items) {
    const m = String(item.id || '').match(/(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return max + 1;
}

function buildExportData(editor, includeRuntime = false) {
  const collision = buildCollision(editor);
  const data = {
    version: 1,
    tileSize: editor.tileSize,
    mapWidth: editor.mapWidth,
    mapHeight: editor.mapHeight,
    tileset: {
      image: editor.tileset.name || 'tileset.png',
      columns: editor.tileset.columns,
      rows: editor.tileset.rows,
      tileCount: editor.tileset.tileCount,
      tileWidth: editor.tileSize,
      tileHeight: editor.tileSize,
    },
    layers: editor.layers.map(l => {
      const out = {
        name: l.name,
        type: l.type || 'tile',
        visible: !!l.visible,
        locked: !!l.locked,
        opacity: l.opacity ?? 1,
        overPlayer: !!l.overPlayer,
        data: Array.from(l.data),
      };
      if (Array.isArray(l.ruleMap) && l.ruleMap.some(v => v)) out.ruleMap = Array.from(l.ruleMap);
      return out;
    }),
    rooms: editor.rooms.map(r => ({ ...r })),
    objects: serializeObjects(editor),
    collision: {
      blockedLayers: [...editor.collision.blockedLayers],
      blockedTiles: [...editor.collision.blockedTiles],
      map: collision,
    },
    autotile: JSON.parse(JSON.stringify(editor.autotile)),
    ruleTiles: JSON.parse(JSON.stringify(editor.ruleTiles || { selectedId: null, paintId: null, tiles: [] })),
  };
  if (includeRuntime) {
    data.tilesetDataUrl = editor.tileset.dataUrl || null;
    data.uiState = readUIState();
    data.uiState.selectedTile = editor.selectedTile;
    data.uiState.roomFloorTile = editor.roomFloorTile;
    // Imagen de guía: solo en autosave, nunca en export JSON
    if (editor.reference && editor.reference.dataUrl) {
      data.reference = {
        name: editor.reference.name || '',
        dataUrl: editor.reference.dataUrl,
        x: editor.reference.x || 0,
        y: editor.reference.y || 0,
        width: editor.reference.width || 0,
        height: editor.reference.height || 0,
        rotation: editor.reference.rotation || 0,
        opacity: editor.reference.opacity ?? 0.5,
        visible: editor.reference.visible !== false,
        locked: !!editor.reference.locked,
      };
    }
  }
  return data;
}

function buildCollision(editor) {
  const size = editor.mapWidth * editor.mapHeight;
  const out = new Array(size).fill(0);
  const blockedLayers = new Set(editor.collision.blockedLayers || []);
  const blockedTiles = new Set((editor.collision.blockedTiles || []).map(n => parseInt(n, 10)));
  for (const layer of editor.layers) {
    if (!blockedLayers.has(layer.name)) continue;
    for (let i = 0; i < size; i++) {
      const v = layer.data[i];
      if (v !== -1) out[i] = 1;
    }
  }
  // Also mark specific blocked tile IDs on any layer
  if (blockedTiles.size > 0) {
    for (const layer of editor.layers) {
      for (let i = 0; i < size; i++) {
        const v = layer.data[i];
        if (blockedTiles.has(v)) out[i] = 1;
      }
    }
  }
  return out;
}

function downloadJSON(editor, filename = null) {
  const name = filename || editor.linkedFileName || 'mapa.json';
  const data = buildExportData(editor);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
  editor.markSaved();
  editor.setStatus(`JSON exportado (${name}).`);
}

function exportJSON(editor) {
  downloadJSON(editor, editor.linkedFileName || 'mapa.json');
}

function buildRuleTilesExport(editor) {
  const rt = editor.ruleTiles || { selectedId: null, paintId: null, tiles: [] };
  return {
    format: 'creador-ruletiles',
    version: 1,
    tileset: {
      image: editor.tileset.name || 'tileset.png',
      columns: editor.tileset.columns,
      rows: editor.tileset.rows,
      tileWidth: editor.tileSize,
      tileHeight: editor.tileSize,
    },
    ruleTiles: {
      selectedId: rt.selectedId || null,
      paintId: null,
      tiles: JSON.parse(JSON.stringify(Array.isArray(rt.tiles) ? rt.tiles : [])),
    },
  };
}

function downloadRuleTiles(editor, filename = 'rule-tiles.json') {
  const data = buildRuleTilesExport(editor);
  if (!data.ruleTiles.tiles.length) {
    editor.setStatus('No hay Rule Tiles para exportar.');
    return false;
  }
  const name = filename || 'rule-tiles.json';
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
  editor.setStatus(`Rule Tiles exportados (${name}).`);
  return true;
}

function supportsFileSystemAccess() {
  return typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function';
}

async function writeJSONToHandle(editor, handle) {
  const data = buildExportData(editor);
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(data, null, 2));
  await writable.close();
  editor.linkedFileHandle = handle;
  editor.linkedFileName = handle.name || editor.linkedFileName || 'mapa.json';
  editor.markSaved();
  editor.setStatus(`Guardado en ${editor.linkedFileName}.`);
}

async function saveJSON(editor) {
  if (editor.linkedFileHandle) {
    try {
      await writeJSONToHandle(editor, editor.linkedFileHandle);
      return true;
    } catch (err) {
      // Si el handle ya no es válido (sesión/permisos), caer a Guardar como / descarga.
      console.warn('No se pudo guardar en el archivo vinculado:', err);
      editor.linkedFileHandle = null;
    }
  }
  return saveJSONAs(editor);
}

async function saveJSONAs(editor) {
  if (supportsFileSystemAccess()) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: editor.linkedFileName || 'mapa.json',
        types: [{ description: 'JSON de mapa', accept: { 'application/json': ['.json'] } }],
      });
      await writeJSONToHandle(editor, handle);
      return true;
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
      console.warn('Save picker falló, usando descarga:', err);
      // fallback a descarga
    }
  }
  downloadJSON(editor, editor.linkedFileName || 'mapa.json');
  return true;
}

async function openLinkedJSON(editor) {
  if (!supportsFileSystemAccess()) return false;
  try {
    const [handle] = await window.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'JSON de mapa', accept: { 'application/json': ['.json'] } }],
    });
    const file = await handle.getFile();
    const text = await file.text();
    const data = JSON.parse(text);
    applyImportedData(editor, data, { markDirty: false, status: null });
    editor.linkedFileHandle = handle;
    editor.linkedFileName = handle.name || file.name || 'mapa.json';
    editor.markSaved();
    editor.setStatus(`Vinculado a ${editor.linkedFileName}.`);
    return true;
  } catch (err) {
    if (err && err.name === 'AbortError') return false;
    throw err;
  }
}

function importJSON(editor, file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        applyImportedData(editor, data, { markDirty: false, status: null });
        // Carga por input: conocemos el nombre pero no tenemos handle escribible.
        editor.linkedFileHandle = null;
        editor.linkedFileName = file?.name || editor.linkedFileName || 'mapa.json';
        editor.markSaved();
        editor.setStatus(`Mapa cargado (${editor.linkedFileName}). Usa "Guardar como" para vincularlo.`);
        resolve(data);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsText(file);
  });
}

function extractRuleTilesPayload(data) {
  if (!data || typeof data !== 'object') throw new Error('JSON inválido.');
  const src = (data.ruleTiles && typeof data.ruleTiles === 'object') ? data.ruleTiles : null;
  if (!src || !Array.isArray(src.tiles) || !src.tiles.length) {
    throw new Error('El JSON no contiene Rule Tiles para importar.');
  }
  const tiles = src.tiles.map(rt => normalizeRuleTile(rt)).filter(rt => rt.id);
  if (!tiles.length) throw new Error('No hay Rule Tiles válidos en el JSON.');
  return {
    tiles,
    selectedId: typeof src.selectedId === 'string' ? src.selectedId : tiles[0].id,
    tileset: data.tileset && typeof data.tileset === 'object' ? data.tileset : null,
  };
}

function ruleTilesTilesetWarning(editor, tilesetInfo) {
  if (!tilesetInfo || typeof tilesetInfo !== 'object') return null;
  const problems = [];
  if (!editor.tileset.image) {
    problems.push('el mapa destino no tiene un tileset cargado');
  } else {
    const srcName = tilesetInfo.image || tilesetInfo.name;
    const dstName = editor.tileset.name || 'tileset.png';
    if (srcName && String(srcName) !== String(dstName)) {
      problems.push(`tileset "${srcName}" vs "${dstName}"`);
    }
    const srcCols = parseInt(tilesetInfo.columns, 10);
    const srcRows = parseInt(tilesetInfo.rows, 10);
    if (Number.isFinite(srcCols) && srcCols !== editor.tileset.columns) {
      problems.push(`columnas ${srcCols} vs ${editor.tileset.columns}`);
    }
    if (Number.isFinite(srcRows) && srcRows !== editor.tileset.rows) {
      problems.push(`filas ${srcRows} vs ${editor.tileset.rows}`);
    }
  }
  if (!problems.length) return null;
  return `Atención: ${problems.join('; ')}. Los IDs de tile se importan tal cual; puede que las imágenes no coincidan.`;
}

function readRuleTilesJSON(editor, file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        const payload = extractRuleTilesPayload(data);
        payload.warning = ruleTilesTilesetWarning(editor, payload.tileset);
        resolve(payload);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsText(file);
  });
}

function applyImportedRuleTiles(editor, payload, mode) {
  if (!payload || !Array.isArray(payload.tiles) || !payload.tiles.length) {
    throw new Error('No hay Rule Tiles para importar.');
  }
  if (mode !== 'merge' && mode !== 'replace') throw new Error('Modo de importación inválido.');

  const current = (editor.ruleTiles && Array.isArray(editor.ruleTiles.tiles)) ? editor.ruleTiles.tiles : [];
  // Los IDs importados pueden ser más altos que los secuenciales del editor
  // (p. ej. después de un reemplazo). Los avanzamos antes de generar otros.
  const bumpSeqs = (list) => {
    let maxRt = 0; let maxR = 0;
    for (const rt of list) {
      const m = String(rt.id).match(/(\d+)/); if (m) maxRt = Math.max(maxRt, parseInt(m[1], 10));
      for (const r of (rt.rules || [])) {
        const mr = String(r.id).match(/(\d+)/); if (mr) maxR = Math.max(maxR, parseInt(mr[1], 10));
      }
    }
    editor._ruleTileIdSeq = Math.max(editor._ruleTileIdSeq || 1, maxRt + 1);
    editor._ruleIdSeq = Math.max(editor._ruleIdSeq || 1, maxR + 1);
  };
  bumpSeqs(current);
  bumpSeqs(payload.tiles);

  let imported;
  if (mode === 'merge') {
    // IDs nuevos para no pisar los sets ya presentes en el mapa destino.
    imported = payload.tiles.map(rt => normalizeRuleTile({
      ...rt,
      id: editor.nextRuleTileId(),
      rules: rt.rules.map(r => ({ ...r, id: editor.nextRuleId() })),
    }));
    editor.ruleTiles = editor.ruleTiles || createDefaultRuleTiles();
    editor.ruleTiles.tiles = current.concat(imported);
  } else {
    // Reemplazo: se conservan los IDs importados y se limpia el ownership anterior.
    imported = payload.tiles.map(rt => normalizeRuleTile(rt));
    const size = editor.mapWidth * editor.mapHeight;
    for (const layer of editor.layers) {
      if (Array.isArray(layer.ruleMap) && layer.ruleMap.length === size) layer.ruleMap.fill('');
    }
    editor.ruleTiles = editor.ruleTiles || createDefaultRuleTiles();
    editor.ruleTiles.tiles = imported;
  }

  editor.ruleTiles.selectedId = imported[0] ? imported[0].id : null;
  editor.ruleTiles.paintId = null;
  editor.markDirty();
  if (editor.ui && editor.ui.refreshRuleTiles) editor.ui.refreshRuleTiles();
  editor.setStatus(mode === 'merge'
    ? `Importados ${imported.length} Rule Tiles (fusionados).`
    : `Importados ${imported.length} Rule Tiles (reemplazaron los anteriores).`);
  return imported.length;
}

function applyImportedData(editor, data, opts = {}) {
  if (!data || typeof data !== 'object') throw new Error('JSON inválido.');
  const w = parseInt(data.mapWidth, 10);
  const h = parseInt(data.mapHeight, 10);
  if (!w || !h) throw new Error('mapWidth/mapHeight inválidos.');

  editor.mapWidth = w;
  editor.mapHeight = h;
  editor.tileSize = parseInt(data.tileSize, 10) || 32;

  // tileset meta (image is not embedded)
  if (data.tileset) {
    editor.tileset.name = data.tileset.image || editor.tileset.name;
    editor.tileset.columns = data.tileset.columns || editor.tileset.columns;
    editor.tileset.rows = data.tileset.rows || editor.tileset.rows;
    editor.tileset.tileCount = data.tileset.tileCount || (editor.tileset.columns * editor.tileset.rows);
  }

  // layers
  if (Array.isArray(data.layers) && data.layers.length > 0) {
    editor.layers = data.layers.map(l => {
      const size = w * h;
      let arr = Array.isArray(l.data) ? l.data.slice(0, size) : [];
      if (arr.length < size) arr = arr.concat(new Array(size - arr.length).fill(-1));
      const out = {
        name: l.name || 'layer',
        type: l.type || 'tile',
        visible: l.visible !== false,
        locked: !!l.locked,
        opacity: l.opacity ?? 1,
        overPlayer: !!l.overPlayer,
        data: arr,
      };
      if (Array.isArray(l.ruleMap)) {
        let rm = l.ruleMap.slice(0, size).map(v => String(v || ''));
        if (rm.length < size) rm = rm.concat(new Array(size - rm.length).fill(''));
        if (rm.some(v => v)) out.ruleMap = rm;
      }
      return out;
    });
  }

  // rooms
  editor.rooms = Array.isArray(data.rooms) ? data.rooms.map(r => ({ ...r })) : [];
  // recompute room id seq
  let maxId = 0;
  for (const r of editor.rooms) {
    const m = String(r.id).match(/(\d+)/);
    if (m) maxId = Math.max(maxId, parseInt(m[1], 10));
  }
  editor._roomIdSeq = maxId + 1;

  // objects (defs con PNG embebido + instancias libres en píxeles del mundo)
  const rawObjects = data.objects && typeof data.objects === 'object' ? data.objects : {};
  const catalog = (Array.isArray(rawObjects.catalog) ? rawObjects.catalog : [])
    .filter(o => o && typeof o === 'object' && o.dataUrl)
    .map(o => {
      const def = {
        id: String(o.id || ''),
        name: String(o.name || 'Objeto'),
        category: String(o.category || 'General'),
        dataUrl: String(o.dataUrl),
        width: Number(o.width) || 0,
        height: Number(o.height) || 0,
      };
      def.collisionBox = editor.normalizeCollisionBox ? editor.normalizeCollisionBox(o) : (o.collisionBox || null);
      return def;
    });
  const validDefIds = new Set(catalog.map(o => o.id));
  const instances = (Array.isArray(rawObjects.instances) ? rawObjects.instances : [])
    .filter(it => it && validDefIds.has(String(it.defId || '')))
    .map(it => ({
      id: String(it.id || ''),
      defId: String(it.defId),
      x: Number(it.x) || 0,
      y: Number(it.y) || 0,
      scale: Number.isFinite(it.scale) ? it.scale : 1,
      rotation: Number.isFinite(it.rotation) ? it.rotation : 0,
      opacity: Number.isFinite(it.opacity) ? it.opacity : 1,
      zIndex: Number.isFinite(it.zIndex) ? it.zIndex : Number(it.y) || 0,
    }));
  editor.objects = { catalog, instances };
  if (typeof rawObjects.snapToGrid === 'boolean') editor.objectSnap = rawObjects.snapToGrid;
  editor.selectedObjectCatalogId = catalog.length ? catalog[0].id : null;
  editor.selectedObjectInstanceId = null;
  editor._objectIdSeq = objectIdSeq(catalog, 'obj_');
  editor._objectInstSeq = objectIdSeq(instances, 'objinst_');
  if (editor.renderer && editor.renderer.clearObjectTextureCache) editor.renderer.clearObjectTextureCache();

  // collision
  if (data.collision) {
    editor.collision.blockedLayers = Array.isArray(data.collision.blockedLayers) ? data.collision.blockedLayers : ['walls','wall_front'];
    editor.collision.blockedTiles = Array.isArray(data.collision.blockedTiles) ? data.collision.blockedTiles : [];
  }

  // autotile
  if (data.autotile && typeof data.autotile === 'object') {
    editor.autotile = {
      ...editor.autotile,
      ...data.autotile,
      roles: { ...(editor.autotile.roles || {}), ...((data.autotile.roles) || {}) },
    };
  }

  // rule tiles (múltiples sets)
  if (data.ruleTiles && typeof data.ruleTiles === 'object') {
    const rawTiles = Array.isArray(data.ruleTiles.tiles) ? data.ruleTiles.tiles : [];
    const tiles = rawTiles.map(rt => normalizeRuleTile(rt)).filter(rt => rt.id);
    editor.ruleTiles = {
      selectedId: typeof data.ruleTiles.selectedId === 'string' ? data.ruleTiles.selectedId : (tiles[0]?.id || null),
      paintId: typeof data.ruleTiles.paintId === 'string' ? data.ruleTiles.paintId : null,
      tiles,
    };
    if (editor.ruleTiles.selectedId && !tiles.find(t => t.id === editor.ruleTiles.selectedId)) editor.ruleTiles.selectedId = tiles[0]?.id || null;
    if (editor.ruleTiles.paintId && !tiles.find(t => t.id === editor.ruleTiles.paintId)) editor.ruleTiles.paintId = null;
    // recompute id seqs
    let maxRt = 0; let maxR = 0;
    for (const rt of tiles) {
      const m = String(rt.id).match(/(\d+)/); if (m) maxRt = Math.max(maxRt, parseInt(m[1], 10));
      for (const r of (rt.rules || [])) { const mr = String(r.id).match(/(\d+)/); if (mr) maxR = Math.max(maxR, parseInt(mr[1], 10)); }
    }
    editor._ruleTileIdSeq = Math.max(editor._ruleTileIdSeq || 1, maxRt + 1);
    editor._ruleIdSeq = Math.max(editor._ruleIdSeq || 1, maxR + 1);
  } else {
    editor.ruleTiles = (typeof createDefaultRuleTiles === 'function') ? createDefaultRuleTiles() : { selectedId: null, paintId: null, tiles: [] };
  }

  editor.history.clear();
  editor.activeLayerIndex = 0;
  if (opts.markDirty !== false) editor.markDirty();
  editor.refreshAll();
  if (opts.status) editor.setStatus(opts.status);
  else if (opts.status !== null) editor.setStatus('Mapa importado desde JSON.');
}

function saveAutosave(editor) {
  if (editor._suppressAutosave) return;
  try {
    const data = buildExportData(editor, true);
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
  } catch (e) {
    // localStorage quota: try saving without the embedded texture
    try {
      const data = buildExportData(editor, true);
      data.tilesetDataUrl = null;
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
      console.warn('Autosave: textura demasiado grande, guardada solo la configuración.', e);
    } catch (e2) {
      console.warn('Autosave failed:', e2);
    }
  }
}

function restoreUIState(ui) {
  if (!ui) return;
  const set = (id, value) => { const el = document.getElementById(id); if (el && value != null) el.value = String(value); };
  const setChecked = (id, value) => { const el = document.getElementById(id); if (el) el.checked = !!value; };
  set('autotile-preset-select', ui.preset);
  set('room-floor-tile', ui.floorTileInput);
  setChecked('chk-tile-ids', ui.showTileIds);
  setChecked('chk-grid', ui.showGrid);
  setChecked('chk-rooms', ui.showRooms);
  setChecked('ref-lock-aspect', ui.refLockAspect !== false);
  setChecked('object-snap', !!ui.objectSnap);
  setChecked('object-collision-visible', ui.showObjectCollision !== false);
  if (ui.tool) {
    document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === ui.tool));
  }
}

function loadAutosave(editor) {
  return new Promise((resolve) => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) { resolve(false); return; }
      const data = JSON.parse(raw);
      if (!data || !data.mapWidth || !data.mapHeight || !Array.isArray(data.layers)) { resolve(false); return; }

      editor._suppressAutosave = true;
      applyImportedData(editor, data, { markDirty: false, status: null });
      restoreUIState(data.uiState);
      if (data.uiState) {
        if (typeof data.uiState.selectedTile === 'number') editor.selectedTile = data.uiState.selectedTile;
        if (typeof data.uiState.roomFloorTile === 'number') {
          editor.roomFloorTile = data.uiState.roomFloorTile;
          const fi = document.getElementById('room-floor-tile');
          if (fi) fi.value = String(editor.roomFloorTile);
        }
        if (typeof data.uiState.showGrid === 'boolean') editor.showGrid = data.uiState.showGrid;
        if (typeof data.uiState.showRooms === 'boolean') editor.showRooms = data.uiState.showRooms;
        if (typeof data.uiState.objectSnap === 'boolean') editor.objectSnap = data.uiState.objectSnap;
        if (typeof data.uiState.showObjectCollision === 'boolean') editor.showObjectCollision = data.uiState.showObjectCollision;
        if (typeof data.uiState.tool === 'string') editor.currentTool = data.uiState.tool;
      }
      if (data.autotile && typeof data.autotile.preset === 'string' && !data.uiState) {
        const sel = document.getElementById('autotile-preset-select');
        if (sel) sel.value = data.autotile.preset;
      }
      const name = data.tileset?.image || 'tileset.png';

      const finish = (ok) => {
        editor._suppressAutosave = false;
        editor.dirty = false;
        editor.linkedFileHandle = null;
        editor.linkedFileName = null;
        editor.refreshAll();
        editor.refreshFileStatus();
        editor.setStatus(ok ? 'Proyecto restaurado (auto-guardado).' : 'Proyecto restaurado (sin textura).');
        saveAutosave(editor);
        resolve(true);
      };

      const restoreReference = () => {
        const ref = data.reference;
        if (!ref || !ref.dataUrl) { finish(!!data.tilesetDataUrl && !!editor.tileset.image); return; }
        const img = new Image();
        img.onload = () => {
          editor.reference.image = img;
          editor.reference.name = ref.name || 'referencia.png';
          editor.reference.dataUrl = ref.dataUrl;
          editor.reference.x = ref.x || 0;
          editor.reference.y = ref.y || 0;
          editor.reference.width = ref.width || img.width;
          editor.reference.height = ref.height || img.height;
          editor.reference.rotation = ref.rotation || 0;
          editor.reference.opacity = ref.opacity ?? 0.5;
          editor.reference.visible = ref.visible !== false;
          editor.reference.locked = !!ref.locked;
          // sync UI
          const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
          set('ref-x', editor.reference.x); set('ref-y', editor.reference.y);
          set('ref-w', editor.reference.width); set('ref-h', editor.reference.height);
          set('ref-opacity', editor.reference.opacity);
          set('ref-rotation', editor.reference.rotation || 0);
          const vis = document.getElementById('ref-visible'); if (vis) vis.checked = editor.reference.visible;
          const lock = document.getElementById('ref-locked'); if (lock) lock.checked = editor.reference.locked;
          const info = document.getElementById('reference-info'); if (info) info.textContent = `Cargada: ${editor.reference.name}`;
          finish(!!editor.tileset.image);
        };
        img.onerror = () => finish(!!editor.tileset.image);
        img.src = ref.dataUrl;
      };

      if (data.tilesetDataUrl) {
        const img = new Image();
        img.onload = () => {
          editor.setTilesetImage(img, name, data.tilesetDataUrl);
          restoreReference();
        };
        img.onerror = () => restoreReference();
        img.src = data.tilesetDataUrl;
      } else {
        restoreReference();
      }
    } catch (e) {
      editor._suppressAutosave = false;
      console.warn('Autosave load failed:', e);
      resolve(false);
    }
  });
}

Object.assign(window, {
  buildExportData, buildCollision, exportJSON, importJSON, applyImportedData,
  saveAutosave, loadAutosave, downloadJSON, openLinkedJSON, saveJSON, saveJSONAs,
  supportsFileSystemAccess,
  buildRuleTilesExport, downloadRuleTiles, extractRuleTilesPayload,
  ruleTilesTilesetWarning, readRuleTilesJSON, applyImportedRuleTiles,
});