





const uiState = { showTileIds: false };
let _tilesetSampleCtx = null;
let _tilesetSampleKey = '';

// Diálogo con 3 opciones: borrar todo, borrar solo la habitación o cancelar.
function askRoomDelete(room) {
  return new Promise((resolve) => {
    const modal = document.getElementById('room-delete-modal');
    if (!modal) {
      resolve(confirm(`¿Eliminar habitación "${room.name}"? (también se limpiarán sus tiles)`) ? 'all' : null);
      return;
    }
    const desc = document.getElementById('room-delete-desc');
    if (desc) desc.textContent = `¿Qué querés hacer con "${room.name}"?`;
    const onKey = (e) => { if (e.key === 'Escape') finish(null); };
    const finish = (choice) => {
      modal.hidden = true;
      document.removeEventListener('keydown', onKey);
      resolve(choice);
    };
    const bind = (id, choice) => {
      const btn = document.getElementById(id);
      if (btn) btn.onclick = () => finish(choice);
    };
    bind('room-delete-all', 'all');
    bind('room-delete-only', 'only');
    bind('room-delete-cancel', null);
    modal.hidden = false;
    document.addEventListener('keydown', onKey);
  });
}

function isTileOpaque(editor, id) {
  const img = editor.tileset.image;
  if (!img || id < 0) return false;
  if (!_tilesetSampleCtx || _tilesetSampleKey !== img.src) {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    _tilesetSampleCtx = c.getContext('2d', { willReadFrequently: true });
    _tilesetSampleCtx.drawImage(img, 0, 0);
    _tilesetSampleKey = img.src;
  }
  const ts = editor.tileSize;
  const col = id % editor.tileset.columns;
  const row = Math.floor(id / editor.tileset.columns);
  const data = _tilesetSampleCtx.getImageData(col * ts, row * ts, ts, ts).data;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
  return false;
}

function initUI(editor) {
  const ui = {
    selectedRoomId: null,
    activeRoleKey: 'floor',

    refreshAll() {
      this.refreshTool();
      this.refreshTilesetInfo();
      this.refreshTilesetSelection();
      this.refreshLayers();
      this.refreshRooms();
      this.refreshObjects();
      this.refreshAutotileRoles();
      this.refreshCollisionUI();
      this.refreshMapSizeInputs();
      if (this.refreshReferenceUI) this.refreshReferenceUI();
      const preview = document.getElementById('room-floor-preview');
      if (preview) preview.textContent = String(editor.roomFloorTile ?? 0);
    },

    refreshTool() {
      document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tool === editor.currentTool);
      });
    },

    refreshMapSizeInputs() {
      const w = document.getElementById('map-width');
      const h = document.getElementById('map-height');
      if (w) w.value = editor.mapWidth;
      if (h) h.value = editor.mapHeight;
    },

    refreshTilesetInfo() {
      const info = document.getElementById('tileset-info');
      const sizeLabel = document.getElementById('tileset-size-label');
      if (editor.tileset.image) {
        if (info) info.textContent = `Cargado: ${editor.tileset.name} (${editor.tileset.image.width}x${editor.tileset.image.height}px)`;
        if (sizeLabel) sizeLabel.textContent = `${editor.tileset.columns}x${editor.tileset.rows} tiles`;
      } else {
        if (info) info.textContent = 'Sin tileset cargado (32x32). Carga un PNG para pintar.';
        if (sizeLabel) sizeLabel.textContent = '';
      }
      drawTilesetCanvas(editor, uiState.showTileIds);
    },

    refreshTilesetSelection() {
      const label = document.getElementById('selected-tile-label');
      if (label) label.textContent = String(editor.selectedTile);
      updateTilesetSelectionBox(editor);
      this.refreshAutotileRoles(); // update swatches highlight context
    },

    refreshLayers() {
      const list = document.getElementById('layers-list');
      if (!list) return;
      list.innerHTML = '';
      // Render top-to-bottom in UI (last layer = top)
      for (let i = editor.layers.length - 1; i >= 0; i--) {
        const layer = editor.layers[i];
        const item = document.createElement('div');
        item.className = 'layer-item' + (i === editor.activeLayerIndex ? ' active' : '');
        item.dataset.index = String(i);

        const vis = document.createElement('button');
        vis.className = 'layer-vis' + (layer.visible ? '' : ' off');
        vis.title = 'Mostrar/ocultar';
        vis.textContent = layer.visible ? '👁' : '·';
        vis.addEventListener('click', (e) => {
          e.stopPropagation();
          layer.visible = !layer.visible;
          editor.markDirty();
          editor.renderer.renderMap();
          editor.renderer.renderGrid();
          this.refreshLayers();
        });

        const lock = document.createElement('button');
        lock.className = 'layer-lock' + (layer.locked ? ' on' : '');
        lock.title = 'Bloquear/desbloquear';
        lock.textContent = layer.locked ? '🔒' : '🔓';
        lock.addEventListener('click', (e) => {
          e.stopPropagation();
          layer.locked = !layer.locked;
          editor.markDirty();
          this.refreshLayers();
        });

        const name = document.createElement('div');
        name.className = 'layer-name';
        name.textContent = layer.name + (layer.overPlayer ? ' (over)' : '');
        name.title = 'Clic para activar. Doble clic para renombrar.';
        name.addEventListener('click', () => editor.setActiveLayer(i));
        name.addEventListener('dblclick', () => {
          const nn = prompt('Nombre de capa:', layer.name);
          if (nn && nn.trim()) {
            layer.name = nn.trim();
            editor.markDirty();
            editor.refreshAll();
          }
        });

        const opacity = document.createElement('input');
        opacity.className = 'layer-opacity';
        opacity.type = 'number';
        opacity.min = '0'; opacity.max = '1'; opacity.step = '0.1';
        opacity.value = String(layer.opacity ?? 1);
        opacity.title = 'Opacidad';
        opacity.addEventListener('change', () => {
          layer.opacity = Math.max(0, Math.min(1, parseFloat(opacity.value) || 1));
          editor.markDirty();
          editor.renderer.renderMap();
        });

        const up = document.createElement('button');
        up.className = 'layer-move'; up.textContent = '▲'; up.title = 'Subir';
        up.addEventListener('click', (e) => { e.stopPropagation(); editor.moveLayer(i, +1); });

        const down = document.createElement('button');
        down.className = 'layer-move'; down.textContent = '▼'; down.title = 'Bajar';
        down.addEventListener('click', (e) => { e.stopPropagation(); editor.moveLayer(i, -1); });

        const del = document.createElement('button');
        del.className = 'layer-del'; del.textContent = '✕'; del.title = 'Eliminar capa';
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm(`¿Eliminar capa "${layer.name}"?`)) editor.removeLayer(i);
        });

        item.addEventListener('click', () => editor.setActiveLayer(i));
        item.append(vis, lock, name, opacity, up, down);
        // small delete at end (reuse grid area by adding another element)
        const delWrap = document.createElement('button');
        delWrap.className = 'layer-del';
        delWrap.textContent = '🗑';
        delWrap.title = 'Eliminar';
        delWrap.addEventListener('click', (e) => { e.stopPropagation(); if (confirm(`¿Eliminar capa "${layer.name}"?`)) editor.removeLayer(i); });
        // replace last cell layout by appending; adjust via CSS grid (we used 6 cols)
        // easiest: put del inside name row area - but we already set grid. Let's just append.
        // Our grid has 6 columns; we appended 6 items. We'll make del the 7th by tweaking.
        // Simpler: replace down with container
        item.replaceChild(down, down);
        // Actually easier to just set gridTemplateColumns inline
        item.style.gridTemplateColumns = '24px 24px 1fr 52px 24px 24px 24px';
        item.appendChild(delWrap);

        list.appendChild(item);
      }
    },

    refreshRooms() {
      const list = document.getElementById('rooms-list');
      if (!list) return;
      list.innerHTML = '';
      for (const room of editor.rooms) {
        const item = document.createElement('div');
        item.className = 'room-item' + (room.id === this.selectedRoomId ? ' active' : '');
        const typeTag = room.type ? ` · ${escapeHtml(room.type)}` : '';
        item.innerHTML = `<div><div>${escapeHtml(room.name)}</div><div class="meta">(${room.x},${room.y}) ${room.w}x${room.h}${typeTag}</div></div>`;
        const del = document.createElement('button');
        del.className = 'layer-del';
        del.textContent = '✕';
        del.title = 'Eliminar habitación';
        del.addEventListener('click', (e) => { e.stopPropagation(); this.deleteRoom(room.id); });
        item.appendChild(del);
        item.addEventListener('click', () => this.selectRoom(room.id));
        list.appendChild(item);
      }
      this.refreshRoomProps();
    },

    refreshObjects() {
      const wrap = document.getElementById('objects-list');
      if (!wrap) return;
      let html = '<div class="hint">Objetos del catálogo (clic para seleccionar):</div><div class="objects-list">';
      for (const def of (editor.objects && editor.objects.catalog) || []) {
        const sel = editor.selectedObjectCatalogId === def.id ? ' active' : '';
        html += `<div class="obj-row${sel}" data-def-id="${escapeAttr(def.id)}">${escapeHtml(def.name)} <span class="meta">(${escapeHtml(def.category || 'General')})</span> <button class="btn small danger" data-obj-del="${escapeAttr(def.id)}" title="Eliminar objeto">✕</button></div>`;
      }
      if (!((editor.objects && editor.objects.catalog) || []).length) html += '<div class="hint">Sin objetos cargados.</div>';
      html += '</div><div class="hint">Instancias (clic para seleccionar/arrastrar en canvas):</div><div class="objects-list">';
      for (const inst of (editor.objects && editor.objects.instances) || []) {
        const def = editor.getObjectDef(inst.defId);
        const name = def ? def.name : '(def eliminada)';
        const sel = editor.selectedObjectInstanceId === inst.id ? ' active' : '';
        html += `<div class="obj-row${sel}" data-inst-id="${escapeAttr(inst.id)}">${escapeHtml(name)} <span class="meta">(${inst.x}, ${inst.y})</span> <button class="btn small danger" data-objinst-del="${escapeAttr(inst.id)}" title="Eliminar instancia">✕</button></div>`;
      }
      if (!((editor.objects && editor.objects.instances) || []).length) html += '<div class="hint">Sin instancias.</div>';
      html += '</div>';
      wrap.innerHTML = html;
      wrap.querySelectorAll('.obj-row').forEach(row => {
        row.addEventListener('click', () => {
          if (row.dataset.defId) editor.setObjectDefSelection(row.dataset.defId);
          else if (row.dataset.instId) editor.setObjectInstanceSelection(row.dataset.instId);
        });
      });
      wrap.querySelectorAll('[data-obj-del]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        editor.removeObjectDef(b.dataset.objDel);
      }));
      wrap.querySelectorAll('[data-objinst-del]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        editor.removeObjectInstance(b.dataset.objinstDel);
      }));

      const snap = document.getElementById('object-snap');
      if (snap) snap.checked = !!editor.objectSnap;
      const colVis = document.getElementById('object-collision-visible');
      if (colVis) colVis.checked = !!editor.showObjectCollision;
      this.refreshObjectProps();
    },

    refreshObjectProps() {
      const wrap = document.getElementById('object-props');
      if (!wrap) return;
      const def = editor.getObjectDef(editor.selectedObjectCatalogId);
      const inst = editor.getObjectInstance(editor.selectedObjectInstanceId);
      const box = def && editor.normalizeCollisionBox ? editor.normalizeCollisionBox(def) : null;
      if (!def && !inst) {
        wrap.innerHTML = '<div class="hint">Seleccioná un objeto o una instancia para editar sus datos.</div>';
        return;
      }

      let html = '<div class="hint small">Los cambios se aplican al salir del campo.</div>';
      if (def) {
        html += `
          <div class="hint">Definición: ${escapeHtml(def.name)}</div>
          <label>Nombre <input type="text" id="obj-edit-name" value="${escapeAttr(def.name)}" /></label>
          <label>Categoría <input type="text" id="obj-edit-category" value="${escapeAttr(def.category || 'General')}" /></label>
          <div class="row">
            <label>Ancho <input type="number" id="obj-edit-w" value="${Number(def.width) || 0}" min="1" /></label>
            <label>Alto <input type="number" id="obj-edit-h" value="${Number(def.height) || 0}" min="1" /></label>
          </div>
          <div class="row">
            <label class="btn small file-btn">Reemplazar PNG<input type="file" id="input-object-replace" accept="image/png" hidden /></label>
          </div>
          <div class="section-title">Caja de colisión (una por definición)</div>
          <label class="inline-check"><input type="checkbox" id="obj-collision-enabled" ${box.enabled ? 'checked' : ''} /> Activar colisión</label>
          <div class="row">
            <label>X <input type="number" id="obj-col-x" value="${box.x}" min="0" step="1" /></label>
            <label>Y <input type="number" id="obj-col-y" value="${box.y}" min="0" step="1" /></label>
          </div>
          <div class="row">
            <label>Ancho <input type="number" id="obj-col-w" value="${box.w}" min="1" step="1" /></label>
            <label>Alto <input type="number" id="obj-col-h" value="${box.h}" min="1" step="1" /></label>
          </div>
          <button class="btn small" id="obj-col-fit" type="button">Ajustar a imagen</button>
          <div class="hint small">Coordenadas en píxeles locales del PNG (imagen ${def.width || 0}x${def.height || 0}). Afecta a todas las instancias.</div>
        `;
      }
      if (inst) {
        html += `
          <div class="hint">Instancia: ${escapeHtml(inst.id)}</div>
          <div class="row">
            <label>X <input type="number" id="obj-inst-x" value="${inst.x}" step="1" /></label>
            <label>Y <input type="number" id="obj-inst-y" value="${inst.y}" step="1" /></label>
          </div>
          <div class="row">
            <label>Escala <input type="number" id="obj-inst-scale" value="${Number.isFinite(inst.scale) ? inst.scale : 1}" min="0.1" step="0.1" /></label>
            <label>Rotación° <input type="number" id="obj-inst-rotation" value="${inst.rotation || 0}" step="15" /></label>
          </div>
          <div class="row">
            <label>Opacidad <input type="number" id="obj-inst-opacity" value="${Number.isFinite(inst.opacity) ? inst.opacity : 1}" min="0" max="1" step="0.05" /></label>
            <label>Z <input type="number" id="obj-inst-z" value="${Number.isFinite(inst.zIndex) ? inst.zIndex : inst.y}" step="1" /></label>
          </div>
        `;
      }
      wrap.innerHTML = html;

      const bindDefText = (id, key) => {
        const el = document.getElementById(id);
        if (el && def) el.addEventListener('change', () => editor.updateObjectDef(def.id, { [key]: el.value }));
      };
      const bindDefNum = (id, key) => {
        const el = document.getElementById(id);
        if (el && def) el.addEventListener('change', () => {
          const v = parseInt(el.value, 10);
          if (Number.isFinite(v) && v > 0) editor.updateObjectDef(def.id, { [key]: v });
        });
      };
      bindDefText('obj-edit-name', 'name');
      bindDefText('obj-edit-category', 'category');
      bindDefNum('obj-edit-w', 'width');
      bindDefNum('obj-edit-h', 'height');

      if (def && box) {
        const currentBox = () => editor.normalizeCollisionBox(def);
        const colEnabled = document.getElementById('obj-collision-enabled');
        if (colEnabled) colEnabled.addEventListener('change', () => {
          editor.setObjectCollisionBox(def.id, { ...currentBox(), enabled: colEnabled.checked });
        });
        const bindColNum = (id, key, min) => {
          const el = document.getElementById(id);
          if (!el) return;
          el.addEventListener('change', () => {
            const v = parseInt(el.value, 10);
            if (!Number.isFinite(v)) return;
            editor.setObjectCollisionBox(def.id, { ...currentBox(), [key]: Math.max(min, v) });
          });
        };
        bindColNum('obj-col-x', 'x', 0);
        bindColNum('obj-col-y', 'y', 0);
        bindColNum('obj-col-w', 'w', 1);
        bindColNum('obj-col-h', 'h', 1);
        const fit = document.getElementById('obj-col-fit');
        if (fit) fit.addEventListener('click', () => {
          editor.setObjectCollisionBox(def.id, {
            enabled: currentBox().enabled,
            x: 0,
            y: 0,
            w: def.width || 0,
            h: def.height || 0,
          });
          editor.setStatus('Caja de colisión ajustada a la imagen.');
        });
      }

      const bindInstNum = (id, key, parse) => {
        const el = document.getElementById(id);
        if (el && inst) el.addEventListener('change', () => {
          const v = parse(el.value);
          if (Number.isFinite(v)) editor.updateObjectInstance(inst.id, { [key]: v });
        });
      };
      const int = (v) => parseInt(v, 10);
      const num = (v) => parseFloat(v);
      bindInstNum('obj-inst-x', 'x', int);
      bindInstNum('obj-inst-y', 'y', int);
      bindInstNum('obj-inst-scale', 'scale', (v) => Math.max(0.1, num(v)));
      bindInstNum('obj-inst-rotation', 'rotation', num);
      bindInstNum('obj-inst-opacity', 'opacity', (v) => Math.max(0, Math.min(1, num(v))));
      bindInstNum('obj-inst-z', 'zIndex', int);

      const replaceInput = document.getElementById('input-object-replace');
      if (replaceInput && def) replaceInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result);
          const img = new Image();
          img.onload = () => {
            editor.updateObjectDef(def.id, { dataUrl, width: img.width, height: img.height });
            editor.setStatus(`PNG reemplazado en "${def.name}".`);
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
        e.target.value = '';
      });
    },

    selectRoom(id) {
      this.selectedRoomId = id;
      this.refreshRooms();
    },

    refreshRoomProps() {
      const wrap = document.getElementById('room-props');
      if (!wrap) return;
      const room = editor.getRoom(this.selectedRoomId);
      if (!room) {
        wrap.innerHTML = '<div class="hint">Dibuja un rectángulo con la herramienta Habitación o Habitación vacía para crear una. Selecciona una habitación para editarla.</div>';
        return;
      }
      const minSize = room.noTiles ? 1 : 3;
      wrap.innerHTML = `
        <label>Nombre <input type="text" id="room-name" value="${escapeAttr(room.name)}" /></label>
        <label>Tipo <input type="text" id="room-type" list="room-type-options" value="${escapeAttr(room.type ?? '')}" placeholder="ej. aula, baño, subida, bajada" /></label>
        <datalist id="room-type-options">
          <option value="aula"></option>
          <option value="baño"></option>
          <option value="subida"></option>
          <option value="bajada"></option>
        </datalist>
        <div class="row">
          <label>X <input type="number" id="room-x" value="${room.x}" min="0" /></label>
          <label>Y <input type="number" id="room-y" value="${room.y}" min="0" /></label>
        </div>
        <div class="row">
          <label>Ancho <input type="number" id="room-w" value="${room.w}" min="${minSize}" /></label>
          <label>Alto <input type="number" id="room-h" value="${room.h}" min="${minSize}" /></label>
        </div>
        <label>Tile suelo <input type="number" id="room-floor" value="${room.floorTile ?? -1}" min="-1" /></label>
        <div class="field">
          <label class="inline-check"><input type="checkbox" id="room-no-tiles" ${room.noTiles ? 'checked' : ''} /> Solo metadata (no pintar/alterar tiles)</label>
        </div>
        <div class="row">
          <button class="btn small" id="room-apply">Aplicar cambios</button>
          <button class="btn small danger" id="room-delete">Eliminar</button>
        </div>
        <div class="hint small">Si no está marcado "Solo metadata", al aplicar se regeneran suelo y paredes (mín. 3x3). Las habitaciones de solo metadata se dibujan en amarillo.</div>
      `;
      wrap.querySelector('#room-apply').addEventListener('click', () => this.applyRoomEdits(room.id));
      wrap.querySelector('#room-delete').addEventListener('click', () => this.deleteRoom(room.id));
    },

    applyRoomEdits(id) {
      const room = editor.getRoom(id);
      if (!room) return;
      const name = document.getElementById('room-name').value.trim() || room.name;
      const type = (document.getElementById('room-type')?.value ?? '').trim();
      const nx = parseInt(document.getElementById('room-x').value, 10);
      const ny = parseInt(document.getElementById('room-y').value, 10);
      const nw = parseInt(document.getElementById('room-w').value, 10);
      const nh = parseInt(document.getElementById('room-h').value, 10);
      const nf = parseInt(document.getElementById('room-floor').value, 10);
      const noTilesEl = document.getElementById('room-no-tiles');
      const noTiles = noTilesEl ? !!noTilesEl.checked : !!room.noTiles;
      const minSize = noTiles ? 1 : 3;
      if ((nw && nw < minSize) || (nh && nh < minSize)) {
        alert(`La habitación debe ser de al menos ${minSize}x${minSize} tiles.`);
        return;
      }

      let effFloor = isNaN(nf) ? (room.floorTile ?? -1) : nf;
      if (!noTiles && effFloor < 0) effFloor = Math.max(0, editor.roomFloorTile ?? 0);
      const old = { ...room };
      const updated = { ...room, name, type, x: isNaN(nx)?room.x:nx, y: isNaN(ny)?room.y:ny, w: isNaN(nw)?room.w:nw, h: isNaN(nh)?room.h:nh, floorTile: effFloor, noTiles };
      if (effFloor >= 0) editor.roomFloorTile = effFloor;

      // Rebuild: clear old, place new. En modo solo metadata no se toca ningún tile.
      const { buildRoomPlacement, buildRoomClear } = window.__autotileHelpers;
      const clearCells = (noTiles || old.noTiles) ? [] : buildRoomClear(editor, old);
      const placeCells = noTiles ? [] : buildRoomPlacement(editor, updated);
      // merge into single change set (apply clears then placements)
      const changes = new Map();
      const applyCell = (c) => {
        const layer = editor.getLayerByName(c.layer);
        if (!layer || !editor.inBounds(c.x, c.y)) return;
        const i = editor.idx(c.x, c.y);
        const key = c.layer + '|' + i;
        const before = changes.has(key) ? changes.get(key).before : layer.data[i];
        changes.set(key, { layer: c.layer, index: i, before, after: c.value });
      };
      for (const c of clearCells) applyCell(c);
      for (const c of placeCells) applyCell(c);

      const final = Array.from(changes.values()).filter(c => c.before !== c.after);
      const doApply = () => {
        for (const ch of final) { const l = editor.getLayerByName(ch.layer); if (l) l.data[ch.index] = ch.after; }
        Object.assign(room, updated);
      };
      const undoApply = () => {
        for (const ch of final) { const l = editor.getLayerByName(ch.layer); if (l) l.data[ch.index] = ch.before; }
        Object.assign(room, old);
      };
      doApply();
      editor.history.push({ type: 'room-edit', do: doApply, undo: undoApply });
      editor.markDirty();
      editor.refreshAll();
      this.selectRoom(id);
      editor.setStatus(noTiles
        ? `Habitación actualizada (solo metadata): ${room.name}`
        : `Habitación actualizada: ${room.name}`);
    },

    deleteRoom(id, mode = null) {
      const room = editor.getRoom(id);
      if (!room) return;

      const run = (deleteTiles) => {
        const changes = [];
        if (deleteTiles) {
          const { buildRoomClear } = window.__autotileHelpers;
          const clearCells = buildRoomClear(editor, room);
          for (const c of clearCells) {
            const layer = editor.getLayerByName(c.layer);
            if (!layer || !editor.inBounds(c.x, c.y)) continue;
            const i = editor.idx(c.x, c.y);
            const before = layer.data[i];
            const after = c.value;
            if (before === after) continue;
            changes.push({ layer: c.layer, index: i, before, after });
          }
        }
        const idx = editor.rooms.findIndex(r => r.id === id);
        const doApply = () => {
          for (const ch of changes) { const l = editor.getLayerByName(ch.layer); if (l) l.data[ch.index] = ch.after; }
          const i2 = editor.rooms.findIndex(r => r.id === id); if (i2 >= 0) editor.rooms.splice(i2, 1);
        };
        const undoApply = () => {
          for (const ch of changes) { const l = editor.getLayerByName(ch.layer); if (l) l.data[ch.index] = ch.before; }
          if (!editor.rooms.find(r => r.id === id)) editor.rooms.splice(Math.min(idx, editor.rooms.length), 0, room);
        };
        doApply();
        editor.history.push({ type: deleteTiles ? 'room-delete' : 'room-delete-only', do: doApply, undo: undoApply });
        if (this.selectedRoomId === id) this.selectedRoomId = null;
        editor.markDirty();
        editor.refreshAll();
        editor.setStatus(deleteTiles
          ? `Eliminada la habitación "${room.name}" y sus tiles.`
          : `Eliminada la habitación "${room.name}" (tiles conservados).`);
      };

      if (mode === 'all' || mode === 'only') { run(mode === 'all'); return; }
      askRoomDelete(room).then((choice) => { if (choice) run(choice === 'all'); });
    },

    refreshAutotileRoles() {
      const wrap = document.getElementById('autotile-roles');
      if (!wrap) return;
      wrap.innerHTML = '';
      const roles = getRoomRoles();
      for (const role of roles) {
        const btn = document.createElement('button');
        btn.className = 'role-btn' + (this.activeRoleKey === role.key ? ' active' : '');
        btn.title = `${role.label} (${role.key})`;
        const swatch = document.createElement('div');
        swatch.className = 'role-swatch';
        const tileId = editor.autotile.roles[role.key];
        paintSwatch(swatch, editor, tileId);
        const name = document.createElement('span');
        name.className = 'role-name';
        name.textContent = role.label + (typeof tileId === 'number' && tileId >= 0 ? ` [${tileId}]` : ' [—]');
        btn.append(swatch, name);
        btn.addEventListener('click', () => {
          this.activeRoleKey = role.key;
          // if a tile is selected, assign it
          if (editor.selectedTile >= 0) {
            setRoleTile(editor, role.key, editor.selectedTile);
            editor.markDirty();
            editor.setStatus(`Rol "${role.label}" asignado al tile ${editor.selectedTile}.`);
          }
          this.refreshAutotileRoles();
        });
        wrap.appendChild(btn);
      }
    },

    refreshCollisionUI() {
      const layersInput = document.getElementById('collision-layers');
      const tilesInput = document.getElementById('collision-tiles');
      if (layersInput) layersInput.value = (editor.collision.blockedLayers || []).join(',');
      if (tilesInput) tilesInput.value = (editor.collision.blockedTiles || []).join(',');
    },
  };

  editor.ui = ui;

  // Autotile helpers are available globally via window from autotiler.js
  window.__autotileHelpers = window;

  bindToolbar(editor, ui);
  bindTileset(editor, ui);
  bindLayersUI(editor, ui);
  bindRoomFloorInput(editor);
  bindCollisionUI(editor, ui);
  bindReferenceUI(editor, ui);
  bindObjectsUI(editor, ui);
  bindKeyboard(editor, ui);
  initBrushTool(editor);
  initRoomTool(editor);
  initObjectTool(editor);

  return ui;
}

function bindObjectsUI(editor, ui) {
  const input = document.getElementById('input-objects');
  if (input) input.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const categoryInput = document.getElementById('object-category');
        const def = {
          id: editor.nextObjectId(),
          name: file.name.replace(/\.[^.]+$/, ''),
          category: (categoryInput && categoryInput.value.trim()) || 'General',
          dataUrl: dataUrl,
          width: img.width,
          height: img.height,
        };
        editor.addObjectDef(def);
        editor.setTool('object');
        editor.setStatus(`Objeto cargado: ${def.name}. Clic en el canvas para colocarlo.`);
        ui.refreshObjects();
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  const snap = document.getElementById('object-snap');
  if (snap) snap.addEventListener('change', (e) => editor.setObjectSnap(e.target.checked));

  const colVis = document.getElementById('object-collision-visible');
  if (colVis) colVis.addEventListener('change', (e) => editor.setObjectCollisionVisible(e.target.checked));
}

function bindToolbar(editor, ui) {
  document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
    btn.addEventListener('click', () => {
      editor.setTool(btn.dataset.tool);
    });
  });

  document.getElementById('btn-undo').addEventListener('click', () => {
    if (editor.history.undo()) { editor.markDirty(); editor.refreshAll(); editor.setStatus('Deshacer.'); }
  });
  document.getElementById('btn-redo').addEventListener('click', () => {
    if (editor.history.redo()) { editor.markDirty(); editor.refreshAll(); editor.setStatus('Rehacer.'); }
  });

  document.getElementById('btn-resize').addEventListener('click', () => {
    const w = parseInt(document.getElementById('map-width').value, 10);
    const h = parseInt(document.getElementById('map-height').value, 10);
    if (!w || !h) return;
    if (!confirm(`¿Cambiar tamaño del mapa a ${w}x${h}? (se preservan tiles dentro del área)`)) return;
    editor.initMap(w, h, true);
    editor.setStatus(`Mapa redimensionado a ${w}x${h}.`);
  });

  document.getElementById('btn-new').addEventListener('click', () => {
    if (!confirm('¿Crear un mapa nuevo? Se perderán los cambios no exportados.')) return;
    const w = parseInt(document.getElementById('map-width').value, 10) || 40;
    const h = parseInt(document.getElementById('map-height').value, 10) || 30;
    editor.autotile = createDefaultAutotileConfig();
    editor.initMap(w, h, false);
    editor.linkedFileHandle = null;
    editor.linkedFileName = null;
    editor.renderer.centerView();
    editor.markDirty();
    editor.setStatus('Nuevo mapa creado (sin archivo vinculado).');
  });

  document.getElementById('btn-open-json').addEventListener('click', async () => {
    try {
      if (supportsFileSystemAccess()) {
        const ok = await openLinkedJSON(editor);
        if (ok) editor.renderer.centerView();
        return;
      }
      // Fallback: input file (sin handle escribible)
      document.getElementById('input-load-json').click();
    } catch (err) {
      alert('Error al abrir JSON: ' + err.message);
    }
  });

  document.getElementById('btn-save-json').addEventListener('click', async () => {
    try { await saveJSON(editor); } catch (err) { alert('Error al guardar JSON: ' + err.message); }
  });

  document.getElementById('btn-save-json-as').addEventListener('click', async () => {
    try { await saveJSONAs(editor); } catch (err) { alert('Error al guardar JSON: ' + err.message); }
  });

  document.getElementById('btn-export').addEventListener('click', () => exportJSON(editor));

  document.getElementById('input-load-json').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      await importJSON(editor, file);
      editor.renderer.centerView();
    } catch (err) {
      alert('Error al importar JSON: ' + err.message);
    }
    e.target.value = '';
  });

  document.getElementById('chk-grid').addEventListener('change', (e) => {
    editor.showGrid = e.target.checked;
    editor.renderer.renderGrid();
  });
  document.getElementById('chk-rooms').addEventListener('change', (e) => {
    editor.showRooms = e.target.checked;
    editor.renderer.renderRooms();
  });

  // Autotile scheme
  const schemeSel = document.getElementById('autotile-scheme');
  schemeSel.value = editor.autotile.scheme || 'bit4';
  schemeSel.addEventListener('change', () => {
    editor.autotile.scheme = schemeSel.value;
    editor.markDirty();
    editor.setStatus(`Esquema de autotile: ${schemeSel.value}`);
  });

  document.getElementById('btn-apply-preset').addEventListener('click', () => {
    const sel = document.getElementById('autotile-preset-select').value;
    if (sel === 'room_builder') applyRoomBuilderPreset(editor);
    else { editor.setStatus('Selecciona un preset para aplicar.'); }
  });

  document.getElementById('chk-tile-ids').addEventListener('change', (e) => {
    uiState.showTileIds = e.target.checked;
    drawTilesetCanvas(editor, uiState.showTileIds);
  });
}

function bindTileset(editor, ui) {
  const input = document.getElementById('input-tileset');
  const canvas = document.getElementById('tileset-canvas');

  input.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      editor.setTilesetImage(img, file.name);
      editor.setStatus(`Tileset cargado: ${file.name}`);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { alert('No se pudo cargar la imagen.'); URL.revokeObjectURL(url); };
    img.src = url;
    e.target.value = '';
  });

  canvas.addEventListener('click', (e) => {
    if (!editor.tileset.image) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / editor.tileSize);
    const y = Math.floor((e.clientY - rect.top) / editor.tileSize);
    if (x < 0 || y < 0 || x >= editor.tileset.columns || y >= editor.tileset.rows) return;
    const id = y * editor.tileset.columns + x;
    editor.selectedTile = id;
    // also assign to active autotile role
    if (ui.activeRoleKey) {
      setRoleTile(editor, ui.activeRoleKey, id);
      editor.markDirty();
    }
    // El tile seleccionado pasa a ser el suelo por defecto de nuevas habitaciones,
    // pero solo si no es un tile vacío/transparente (los hay mucho en esta hoja).
    const floorInput = document.getElementById('room-floor-tile');
    if (isTileOpaque(editor, id)) {
      editor.roomFloorTile = id;
      if (floorInput) floorInput.value = String(id);
      editor.setStatus(`Suelo = tile ${id}`);
    } else {
      editor.setStatus(`Tile ${id} está vacío: no se puede usar como suelo.`);
    }
    ui.refreshTilesetSelection();
    const preview = document.getElementById('room-floor-preview');
    if (preview) preview.textContent = String(editor.roomFloorTile ?? 0);
  });
}

function bindLayersUI(editor, ui) {
  document.getElementById('btn-add-layer').addEventListener('click', () => {
    const name = prompt('Nombre de la nueva capa:', `layer_${editor.layers.length + 1}`);
    if (name === null) return;
    editor.addLayer(name.trim() || undefined);
  });
}

function bindRoomFloorInput(editor) {
  const input = document.getElementById('room-floor-tile');
  if (!input) return;
  const sync = () => {
    const v = parseInt(input.value, 10);
    // Nunca dejamos el suelo en -1 por un campo vacío: eso daba habitaciones sin suelo.
    if (!Number.isNaN(v) && v >= 0) {
      editor.roomFloorTile = v;
    } else {
      editor.roomFloorTile = Math.max(0, editor.roomFloorTile ?? 0);
      input.value = String(editor.roomFloorTile);
      editor.setStatus(`Tile ${input.value} está vacío: se mantuvo el suelo anterior.`);
    }
    editor.markDirty();
  };
  input.addEventListener('change', sync);
  input.addEventListener('input', sync);
  // init from current state
  input.value = String(editor.roomFloorTile ?? 0);
}

function bindCollisionUI(editor, ui) {
  const layersInput = document.getElementById('collision-layers');
  const tilesInput = document.getElementById('collision-tiles');
  const parseList = (s) => s.split(',').map(x => x.trim()).filter(Boolean);
  layersInput.addEventListener('change', () => {
    editor.collision.blockedLayers = parseList(layersInput.value);
    editor.markDirty();
  });
  tilesInput.addEventListener('change', () => {
    editor.collision.blockedTiles = parseList(tilesInput.value).map(n => parseInt(n, 10)).filter(n => !Number.isNaN(n));
    editor.markDirty();
  });
}

function bindReferenceUI(editor, ui) {
  const input = document.getElementById('input-reference');
  const info = document.getElementById('reference-info');
  const x = document.getElementById('ref-x');
  const y = document.getElementById('ref-y');
  const w = document.getElementById('ref-w');
  const h = document.getElementById('ref-h');
  const opacity = document.getElementById('ref-opacity');
  const rotation = document.getElementById('ref-rotation');
  const rotateBtn = document.getElementById('btn-ref-rotate');
  const visible = document.getElementById('ref-visible');
  const locked = document.getElementById('ref-locked');
  const lockAspect = document.getElementById('ref-lock-aspect');
  const fit = document.getElementById('btn-ref-fit');
  const clear = document.getElementById('btn-ref-clear');

  const syncUI = () => {
    const r = editor.reference;
    if (x) x.value = String(Math.round(r.x || 0));
    if (y) y.value = String(Math.round(r.y || 0));
    if (w) w.value = String(Math.round(r.width || 0));
    if (h) h.value = String(Math.round(r.height || 0));
    if (opacity) opacity.value = String(r.opacity ?? 0.5);
    if (rotation) rotation.value = String(r.rotation || 0);
    if (visible) visible.checked = r.visible !== false;
    if (locked) locked.checked = !!r.locked;
    if (info) info.textContent = r.image ? `Cargada: ${r.name} (${r.image.width}x${r.image.height})` : 'Sin imagen de guía. No se exporta al JSON.';
  };

  input.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        editor.setReferenceImage(img, file.name, String(reader.result));
        syncUI();
        editor.setStatus(`Imagen de guía cargada: ${file.name}`);
      };
      img.onerror = () => alert('No se pudo cargar la imagen de guía.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  const apply = (source) => {
    const r = editor.reference;
    r.x = parseFloat(x.value) || 0;
    r.y = parseFloat(y.value) || 0;
    let nw = Math.max(1, parseFloat(w.value) || r.width || 1);
    let nh = Math.max(1, parseFloat(h.value) || r.height || 1);
    const keep = lockAspect && lockAspect.checked && r.image && r.image.width > 0 && r.image.height > 0;
    const aspect = (r.image && r.image.height) ? (r.image.width / r.image.height) : (r.width && r.height ? r.width / r.height : 1);
    if (keep && (source === 'w' || source === 'h')) {
      if (source === 'w') nh = Math.max(1, Math.round(nw / aspect));
      else nw = Math.max(1, Math.round(nh * aspect));
    }
    r.width = nw;
    r.height = nh;
    r.opacity = Math.max(0, Math.min(1, parseFloat(opacity.value)));
    r.rotation = parseFloat(rotation?.value) || 0;
    r.visible = !!visible.checked;
    r.locked = !!locked.checked;
    editor.markDirty();
    editor.renderer.renderReference();
    syncUI();
  };

  [x, y, opacity, rotation, visible, locked].forEach(el => {
    if (!el) return;
    el.addEventListener('change', () => apply());
    el.addEventListener('input', () => { if (el === opacity) apply(); });
  });
  if (w) { w.addEventListener('change', () => apply('w')); w.addEventListener('input', () => apply('w')); }
  if (h) { h.addEventListener('change', () => apply('h')); h.addEventListener('input', () => apply('h')); }
  if (rotateBtn) rotateBtn.addEventListener('click', () => {
    editor.reference.rotation = ((editor.reference.rotation || 0) + 90) % 360;
    editor.markDirty();
    editor.renderer.renderReference();
    syncUI();
  });

  fit.addEventListener('click', () => {
    const r = editor.reference;
    if (!r.image) return;
    r.x = 0; r.y = 0;
    r.width = editor.mapWidth * editor.tileSize;
    r.height = editor.mapHeight * editor.tileSize;
    editor.markDirty();
    editor.renderer.renderReference();
    syncUI();
  });

  clear.addEventListener('click', () => {
    editor.clearReferenceImage();
    syncUI();
    editor.setStatus('Imagen de guía quitada.');
  });

  // expose for restore
  ui.refreshReferenceUI = syncUI;
  syncUI();
}

function bindKeyboard(editor, ui) {
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;

    if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (editor.history.undo()) { editor.markDirty(); editor.refreshAll(); editor.setStatus('Deshacer.'); }
      return;
    }
    if ((e.ctrlKey && e.key.toLowerCase() === 'y') || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'z')) {
      e.preventDefault();
      if (editor.history.redo()) { editor.markDirty(); editor.refreshAll(); editor.setStatus('Rehacer.'); }
      return;
    }
    if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveJSON(editor).catch(err => alert('Error al guardar JSON: ' + err.message));
      return;
    }

    const keyMap = { b: 'brush', e: 'eraser', r: 'rect', g: 'fill', i: 'eyedropper', h: 'room', m: 'room-empty', o: 'object' };
    const tool = keyMap[e.key.toLowerCase()];
    if (tool) { editor.setTool(tool); return; }
  });
}

function drawTilesetCanvas(editor, showIds = false) {
  const canvas = document.getElementById('tileset-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const img = editor.tileset.image;
  if (!img) {
    canvas.width = 256; canvas.height = 128;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = '#888';
    ctx.font = '12px sans-serif';
    ctx.fillText('Carga un tileset PNG', 10, 20);
    ctx.fillText('(32x32 px por tile)', 10, 40);
    return;
  }
  canvas.width = img.width;
  canvas.height = img.height;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);

  // grid overlay
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1;
  const ts = editor.tileSize;
  for (let x = 0; x <= editor.tileset.columns; x++) {
    ctx.beginPath(); ctx.moveTo(x * ts + 0.5, 0); ctx.lineTo(x * ts + 0.5, img.height); ctx.stroke();
  }
  for (let y = 0; y <= editor.tileset.rows; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * ts + 0.5); ctx.lineTo(img.width, y * ts + 0.5); ctx.stroke();
  }

  if (showIds) {
    ctx.font = '9px monospace';
    ctx.textBaseline = 'top';
    for (let r = 0; r < editor.tileset.rows; r++) {
      for (let c = 0; c < editor.tileset.columns; c++) {
        const id = r * editor.tileset.columns + c;
        const x = c * ts + 2;
        const y = r * ts + 2;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(x - 1, y - 1, 22, 11);
        ctx.fillStyle = '#ffff00';
        ctx.fillText(String(id), x, y);
      }
    }
  }
}

function updateTilesetSelectionBox(editor) {
  const sel = document.getElementById('tileset-selection');
  const canvas = document.getElementById('tileset-canvas');
  if (!sel || !canvas) return;
  const id = editor.selectedTile;
  if (id < 0 || !editor.tileset.image) { sel.style.display = 'none'; return; }
  const ts = editor.tileSize;
  const col = id % editor.tileset.columns;
  const row = Math.floor(id / editor.tileset.columns);
  // position relative to canvas within scrollable wrap
  const canvasRect = canvas.getBoundingClientRect();
  const wrapRect = canvas.parentElement.getBoundingClientRect();
  // simpler: use canvas offset inside wrap
  sel.style.display = 'block';
  sel.style.left = (canvas.offsetLeft + col * ts) + 'px';
  sel.style.top = (canvas.offsetTop + row * ts) + 'px';
  sel.style.width = ts + 'px';
  sel.style.height = ts + 'px';
}

function paintSwatch(el, editor, tileId) {
  el.style.backgroundImage = 'none';
  el.style.backgroundColor = '#111';
  if (!editor.tileset.image || tileId < 0) return;
  // draw a small preview using a mini canvas data url
  const ts = editor.tileSize;
  const col = tileId % editor.tileset.columns;
  const row = Math.floor(tileId / editor.tileset.columns);
  const c = document.createElement('canvas');
  c.width = ts; c.height = ts;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  try {
    ctx.drawImage(editor.tileset.image, col * ts, row * ts, ts, ts, 0, 0, ts, ts);
    el.style.backgroundImage = `url(${c.toDataURL()})`;
    el.style.backgroundSize = 'cover';
  } catch (e) { /* ignore */ }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
function escapeAttr(s) { return escapeHtml(s).replace(/"/g, '&quot;'); }

window.initUI = initUI;