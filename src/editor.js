



const DEFAULT_LAYERS = [
  { name: 'floor',      type: 'tile', visible: true, locked: false, opacity: 1, overPlayer: false },
  { name: 'walls',      type: 'tile', visible: true, locked: false, opacity: 1, overPlayer: false },
  { name: 'wall_front', type: 'tile', visible: true, locked: false, opacity: 1, overPlayer: false },
  { name: 'wall_top',   type: 'tile', visible: true, locked: false, opacity: 1, overPlayer: true  },
  { name: 'decor',      type: 'tile', visible: true, locked: false, opacity: 1, overPlayer: false },
];

function createEditor() {
  const editor = {
    tileSize: 32,
    mapWidth: 40,
    mapHeight: 30,
    layers: [],
    rooms: [],
    activeLayerIndex: 0,
    selectedTile: 0,
    roomFloorTile: 0,
    currentTool: 'brush',
    objects: { catalog: [], instances: [] },
    objectSnap: false,
    selectedObjectCatalogId: null,
    selectedObjectInstanceId: null,
    tileset: {
      image: null,      // HTMLImageElement
      name: 'tileset.png',
      columns: 8,
      rows: 8,
      tileCount: 64,
    },
    autotile: createDefaultAutotileConfig(),
    collision: {
      blockedLayers: ['walls', 'wall_front'],
      blockedTiles: [],
    },
    ruleTiles: createDefaultRuleTiles(),
    reference: {
      image: null,
      name: '',
      dataUrl: null,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      rotation: 0,
      opacity: 0.5,
      visible: true,
      locked: false,
    },
    history: new History(),
    renderer: null,
    ui: null,
    dirty: false,
    linkedFileHandle: null,
    linkedFileName: null,
    showGrid: true,
    showRooms: true,
    showObjectCollision: true,
    _listeners: new Set(),
    _roomIdSeq: 1,
    _objectIdSeq: 1,
    _objectInstSeq: 1,
    _ruleTileIdSeq: 1,
    _ruleIdSeq: 1,

    // ---- events ----
    on(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); },
    emit() { for (const fn of this._listeners) fn(this); },

    // ---- init ----
    initMap(width = 40, height = 30, preserve = false) {
      const old = { layers: this.layers, width: this.mapWidth, height: this.mapHeight };
      this.mapWidth = clampInt(width, 1, 400);
      this.mapHeight = clampInt(height, 1, 400);
      if (!preserve || old.layers.length === 0) {
        this.layers = DEFAULT_LAYERS.map(def => this._makeLayer(def));
        this.rooms = [];
        this.objects = { catalog: [], instances: [] };
        this.selectedObjectCatalogId = null;
        this.selectedObjectInstanceId = null;
        this.activeLayerIndex = 0;
        this.history.clear();
        this._roomIdSeq = 1;
        this._objectIdSeq = 1;
        this._objectInstSeq = 1;
        this._ruleTileIdSeq = 1;
        this._ruleIdSeq = 1;
        this.ruleTiles = createDefaultRuleTiles();
        if (this.renderer && this.renderer.clearObjectTextureCache) this.renderer.clearObjectTextureCache();
      } else {
        this.layers = old.layers.map(layer => {
          const next = {
            ...layer,
            data: resizeData(layer.data, old.width, old.height, this.mapWidth, this.mapHeight),
          };
          if (Array.isArray(layer.ruleMap)) {
            next.ruleMap = resizeRuleMap(layer.ruleMap, old.width, old.height, this.mapWidth, this.mapHeight);
          } else {
            delete next.ruleMap;
          }
          return next;
        });
        this.rooms = this.rooms.filter(r => r.x < this.mapWidth && r.y < this.mapHeight);
      }
      this.dirty = true;
      this.refreshAll();
    },

    _makeLayer(def) {
      const size = this.mapWidth * this.mapHeight;
      const layer = {
        name: def.name,
        type: def.type || 'tile',
        visible: def.visible !== false,
        locked: !!def.locked,
        opacity: def.opacity ?? 1,
        overPlayer: !!def.overPlayer,
        data: new Array(size).fill(-1),
      };
      if (Array.isArray(def.ruleMap)) {
        layer.ruleMap = resizeRuleMap(def.ruleMap, def.ruleMapWidth || this.mapWidth, def.ruleMapHeight || this.mapHeight, this.mapWidth, this.mapHeight);
      }
      return layer;
    },

    // ---- layers ----
    get activeLayer() { return this.layers[this.activeLayerIndex] || null; },
    getLayerByName(name) { return this.layers.find(l => l.name === name) || null; },
    ensureLayer(name, def = {}) {
      let l = this.getLayerByName(name);
      if (!l) {
        l = this._makeLayer({ name, type: 'tile', visible: true, locked: false, opacity: 1, overPlayer: !!def.overPlayer });
        this.layers.push(l);
      }
      return l;
    },
    addLayer(name) {
      const base = name || `layer_${this.layers.length + 1}`;
      let unique = base;
      let i = 2;
      while (this.layers.some(l => l.name === unique)) unique = `${base}_${i++}`;
      const layer = this._makeLayer({ name: unique, type: 'tile', visible: true, locked: false, opacity: 1 });
      this.layers.push(layer);
      this.activeLayerIndex = this.layers.length - 1;
      this.markDirty();
      this.refreshAll();
      return layer;
    },
    removeLayer(index) {
      if (this.layers.length <= 1) return;
      this.layers.splice(index, 1);
      if (this.activeLayerIndex >= this.layers.length) this.activeLayerIndex = this.layers.length - 1;
      this.markDirty();
      this.refreshAll();
    },
    moveLayer(index, dir) {
      const ni = index + dir;
      if (ni < 0 || ni >= this.layers.length) return;
      const [item] = this.layers.splice(index, 1);
      this.layers.splice(ni, 0, item);
      if (this.activeLayerIndex === index) this.activeLayerIndex = ni;
      else if (this.activeLayerIndex === ni) this.activeLayerIndex = index;
      this.markDirty();
      this.refreshAll();
    },
    setActiveLayer(index) {
      if (index >= 0 && index < this.layers.length) {
        this.activeLayerIndex = index;
        this.emit();
        if (this.ui) this.ui.refreshLayers();
      }
    },

    // ---- tiles ----
    inBounds(x, y) { return x >= 0 && y >= 0 && x < this.mapWidth && y < this.mapHeight; },
    idx(x, y) { return y * this.mapWidth + x; },
    getTile(layerName, x, y) {
      const l = this.getLayerByName(layerName);
      if (!l || !this.inBounds(x, y)) return -1;
      return l.data[this.idx(x, y)];
    },
    getTileOwner(layerName, x, y) {
      const l = this.getLayerByName(layerName);
      if (!l || !this.inBounds(x, y)) return '';
      const rm = (typeof getLayerRuleMap === 'function') ? getLayerRuleMap(l, this.mapWidth * this.mapHeight) : (Array.isArray(l.ruleMap) ? l.ruleMap : null);
      return rm ? String(rm[this.idx(x, y)] || '') : '';
    },
    setTile(layerName, x, y, value) {
      const l = this.getLayerByName(layerName);
      if (!l || l.locked || !this.inBounds(x, y)) return false;
      const i = this.idx(x, y);
      if (l.data[i] === value) return false;
      l.data[i] = value;
      return true;
    },
    setTileInLayer(layer, x, y, value) {
      if (!layer || layer.locked || !this.inBounds(x, y)) return false;
      const i = this.idx(x, y);
      if (layer.data[i] === value) return false;
      layer.data[i] = value;
      return true;
    },
    getTileFromLayer(layer, x, y) {
      if (!layer || !this.inBounds(x, y)) return -1;
      return layer.data[this.idx(x, y)];
    },

    // ---- paint operations (recorded) ----
    _mergeEngineChanges(changes, engineChanges) {
      if (!Array.isArray(engineChanges) || !engineChanges.length) return;
      const size = this.mapWidth * this.mapHeight;
      for (const e of engineChanges) {
        const layer = this.getLayerByName(e.layer);
        if (!layer || layer.locked || !this.inBounds(e.x, e.y)) continue;
        const i = this.idx(e.x, e.y);
        const rm = (typeof ensureLayerRuleMap === 'function') ? ensureLayerRuleMap(layer, size) : null;
        const before = layer.data[i];
        const beforeOwner = rm ? String(rm[i] || '') : '';
        const after = e.value;
        const afterOwner = String(e.ruleOwner || '');
        if (before === after && beforeOwner === afterOwner) continue;
        layer.data[i] = after;
        if (rm) rm[i] = afterOwner;
        const existing = changes.find(ch => ch.layer === layer.name && ch.index === i);
        if (existing) {
          existing.after = after;
          existing.afterOwner = afterOwner;
          existing.hasOwner = true;
        } else {
          changes.push({ layer: layer.name, index: i, x: e.x, y: e.y, before, after, beforeOwner, afterOwner, hasOwner: true });
        }
      }
    },

    paintCells(cells, layerName = null) {
      // cells: [{x,y,value,layer?,ruleOwner?,prevRuleOwner?}]
      const changes = [];
      const size = this.mapWidth * this.mapHeight;
      const normalPointsByLayer = new Map();
      for (const c of cells) {
        const layer = c.layer ? this.getLayerByName(c.layer) : (layerName ? this.getLayerByName(layerName) : this.activeLayer);
        if (!layer || layer.locked || !this.inBounds(c.x, c.y)) continue;
        const i = this.idx(c.x, c.y);
        const before = layer.data[i];
        const after = c.value;
        const hasOwner = Object.prototype.hasOwnProperty.call(c, 'ruleOwner');
        const rmExisting = (Array.isArray(layer.ruleMap) && layer.ruleMap.length === size) ? layer.ruleMap : null;
        const rm = (hasOwner && typeof ensureLayerRuleMap === 'function') ? ensureLayerRuleMap(layer, size) : rmExisting;
        const beforeOwner = rm ? String(rm[i] || '') : '';
        // Normal paint (no explicit owner) clears ownership if a ruleMap exists.
        const afterOwner = hasOwner ? String(c.ruleOwner || '') : (rm ? '' : beforeOwner);
        const ownerChanged = rm ? (beforeOwner !== afterOwner) : false;
        if (before === after && !ownerChanged) continue;
        changes.push({ layer: layer.name, index: i, x: c.x, y: c.y, before, after, beforeOwner, afterOwner, hasOwner: hasOwner || !!rm });
        layer.data[i] = after;
        if (rm) rm[i] = afterOwner;
        if (!hasOwner) {
          if (!normalPointsByLayer.has(layer.name)) normalPointsByLayer.set(layer.name, []);
          normalPointsByLayer.get(layer.name).push({ x: c.x, y: c.y });
        }
      }
      // Ordinary paint can change a rule tile neighbor: recompute owned cells nearby.
      if (typeof recomputeRuleTileChanges === 'function') {
        for (const [name, pts] of normalPointsByLayer) {
          this._mergeEngineChanges(changes, recomputeRuleTileChanges(this, name, pts));
        }
      }
      if (changes.length === 0) return false;
      this.history.push({
        type: 'paint',
        do: () => {
          for (const ch of changes) {
            const l = this.getLayerByName(ch.layer); if (!l) continue;
            l.data[ch.index] = ch.after;
            if (ch.hasOwner && typeof ensureLayerRuleMap === 'function') ensureLayerRuleMap(l, size)[ch.index] = ch.afterOwner;
          }
        },
        undo: () => {
          for (const ch of changes) {
            const l = this.getLayerByName(ch.layer); if (!l) continue;
            l.data[ch.index] = ch.before;
            if (ch.hasOwner && typeof ensureLayerRuleMap === 'function') ensureLayerRuleMap(l, size)[ch.index] = ch.beforeOwner;
          }
        },
      });
      this.markDirty();
      this.renderer?.renderMap();
      return true;
    },

    beginStroke() {
      this._strokeChanges = new Map(); // key: layerName|index -> change
      this._strokeActive = true;
    },
    strokeCell(layerName, x, y, value) {
      if (!this._strokeActive) return false;
      const layer = this.getLayerByName(layerName) || this.activeLayer;
      if (!layer || layer.locked || !this.inBounds(x, y)) return false;
      const i = this.idx(x, y);
      const key = layer.name + '|' + i;
      const prev = this._strokeChanges.get(key);
      const size = this.mapWidth * this.mapHeight;
      const rm = (Array.isArray(layer.ruleMap) && layer.ruleMap.length === size) ? layer.ruleMap : null;
      const before = prev ? prev.before : layer.data[i];
      const beforeOwner = prev ? prev.beforeOwner : (rm ? String(rm[i] || '') : '');
      const after = value;
      const afterOwner = rm ? '' : beforeOwner; // normal paint clears rule ownership
      const hasOwner = !!(prev ? prev.hasOwner : rm);
      if (before === after && beforeOwner === afterOwner && !prev) return false;
      layer.data[i] = after;
      if (rm) rm[i] = afterOwner;
      if (before === after && beforeOwner === afterOwner) this._strokeChanges.delete(key);
      else this._strokeChanges.set(key, { layer: layer.name, index: i, x, y, before, after, beforeOwner, afterOwner, hasOwner });
      // Normal paint can change a rule tile neighbor: recompute owned cells nearby.
      if (typeof recomputeRuleTileChanges === 'function') {
        this._strokeApplyChanges(recomputeRuleTileChanges(this, layer.name, [{ x, y }]));
      }
      this.renderer?.renderLayer(layer);
      return true;
    },
    _strokeApplyChanges(changes) {
      if (!this._strokeActive || !Array.isArray(changes) || !changes.length) return false;
      const size = this.mapWidth * this.mapHeight;
      let applied = false;
      for (const c of changes) {
        const layer = this.getLayerByName(c.layer);
        if (!layer || !this.inBounds(c.x, c.y)) continue;
        const i = this.idx(c.x, c.y);
        const key = layer.name + '|' + i;
        const prev = this._strokeChanges.get(key);
        const hasOwner = Object.prototype.hasOwnProperty.call(c, 'ruleOwner') || !!(prev && prev.hasOwner);
        const rm = (hasOwner && typeof ensureLayerRuleMap === 'function') ? ensureLayerRuleMap(layer, size) : ((Array.isArray(layer.ruleMap) && layer.ruleMap.length === size) ? layer.ruleMap : null);
        const before = prev ? prev.before : layer.data[i];
        const beforeOwner = prev ? prev.beforeOwner : (rm ? String(rm[i] || '') : '');
        const after = c.value;
        const afterOwner = hasOwner ? String(Object.prototype.hasOwnProperty.call(c, 'ruleOwner') ? (c.ruleOwner || '') : (rm ? String(rm[i] || '') : '')) : beforeOwner;
        if (before === after && beforeOwner === afterOwner) {
          if (prev) this._strokeChanges.delete(key);
          continue;
        }
        layer.data[i] = after;
        if (rm && hasOwner) rm[i] = afterOwner;
        this._strokeChanges.set(key, { layer: layer.name, index: i, x: c.x, y: c.y, before, after, beforeOwner, afterOwner, hasOwner });
        applied = true;
      }
      if (applied) this.renderer?.renderMap();
      return applied;
    },
    strokeRulePoints(layerName, points) {
      const rt = (typeof getActivePaintRuleTile === 'function') ? getActivePaintRuleTile(this) : null;
      if (!rt) return false;
      const changes = buildRuleTilePaintChanges(this, layerName, points, rt.id);
      return this._strokeApplyChanges(changes);
    },
    strokeRuleErasePoints(layerName, points) {
      const changes = buildRuleTileEraseChanges(this, layerName, points);
      return this._strokeApplyChanges(changes);
    },
    endStroke() {
      if (!this._strokeActive) return false;
      this._strokeActive = false;
      const changes = Array.from(this._strokeChanges.values());
      this._strokeChanges = null;
      if (changes.length === 0) return false;
      const size = this.mapWidth * this.mapHeight;
      this.history.push({
        type: 'paint',
        do: () => {
          for (const ch of changes) {
            const l = this.getLayerByName(ch.layer); if (!l) continue;
            l.data[ch.index] = ch.after;
            if (ch.hasOwner && typeof ensureLayerRuleMap === 'function') ensureLayerRuleMap(l, size)[ch.index] = ch.afterOwner;
          }
        },
        undo: () => {
          for (const ch of changes) {
            const l = this.getLayerByName(ch.layer); if (!l) continue;
            l.data[ch.index] = ch.before;
            if (ch.hasOwner && typeof ensureLayerRuleMap === 'function') ensureLayerRuleMap(l, size)[ch.index] = ch.beforeOwner;
          }
        },
      });
      this.markDirty();
      return true;
    },

    // ---- rooms ----
    nextRoomId() { return 'room_' + (this._roomIdSeq++); },
    addRoom(room) {
      this.rooms.push(room);
      this.markDirty();
    },
    removeRoom(id) {
      const i = this.rooms.findIndex(r => r.id === id);
      if (i >= 0) {
        this.rooms.splice(i, 1);
        this.markDirty();
        this.refreshAll();
      }
    },
    getRoom(id) { return this.rooms.find(r => r.id === id) || null; },

    // ---- objects ----
    nextObjectId() { return 'obj_' + (this._objectIdSeq++); },
    nextObjectInstanceId() { return 'objinst_' + (this._objectInstSeq++); },
    getObjectDef(id) { return (this.objects.catalog || []).find(o => o.id === id) || null; },
    getObjectInstance(id) { return (this.objects.instances || []).find(o => o.id === id) || null; },
    setObjectSnap(enabled) {
      this.objectSnap = !!enabled;
      if (this.ui) this.ui.refreshAll();
      this.setStatus(this.objectSnap ? 'Snap a grilla activado para objetos.' : 'Snap a grilla desactivado para objetos.');
    },
    snapObjectPoint(x, y, bypass = false) {
      if (!this.objectSnap || bypass) return { x, y };
      const ts = this.tileSize;
      return { x: Math.round(x / ts) * ts, y: Math.round(y / ts) * ts };
    },

    // Una sola caja por definición, en píxeles locales del PNG.
    normalizeCollisionBox(def) {
      const iw = Math.max(0, Math.round(Number(def?.width) || 0));
      const ih = Math.max(0, Math.round(Number(def?.height) || 0));
      const raw = def && def.collisionBox && typeof def.collisionBox === 'object' ? def.collisionBox : null;
      const toInt = (v, fallback) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.round(n) : fallback;
      };
      const enabled = !!(raw && raw.enabled);
      if (!raw || !iw || !ih) return { enabled, x: 0, y: 0, w: iw, h: ih };
      const x = Math.min(Math.max(toInt(raw.x, 0), 0), iw - 1);
      const y = Math.min(Math.max(toInt(raw.y, 0), 0), ih - 1);
      const w = Math.min(Math.max(toInt(raw.w, iw - x), 1), iw - x);
      const h = Math.min(Math.max(toInt(raw.h, ih - y), 1), ih - y);
      return { enabled, x, y, w, h };
    },
    getObjectCollisionBox(defId) {
      const def = this.getObjectDef(defId);
      return def ? this.normalizeCollisionBox(def) : null;
    },
    setObjectCollisionBox(defId, box) {
      const def = this.getObjectDef(defId);
      if (!def) return;
      const merged = {
        ...def,
        collisionBox: { ...(def.collisionBox || {}), ...(box || {}) },
      };
      this.updateObjectDef(defId, { collisionBox: this.normalizeCollisionBox(merged) });
    },
    setObjectCollisionVisible(enabled) {
      this.showObjectCollision = !!enabled;
      if (this.renderer && this.renderer.renderObjectInstances) this.renderer.renderObjectInstances();
      if (this.ui && this.ui.refreshObjects) this.ui.refreshObjects();
      this.setStatus(this.showObjectCollision ? 'Colisión de objetos visible.' : 'Colisión de objetos oculta.');
    },

    setObjectDefSelection(id) {
      this.selectedObjectCatalogId = id;
      this.selectedObjectInstanceId = null;
      if (this.renderer && this.renderer.renderObjectInstances) this.renderer.renderObjectInstances();
      if (this.ui && this.ui.refreshObjects) this.ui.refreshObjects();
    },
    setObjectInstanceSelection(id) {
      this.selectedObjectInstanceId = id;
      const inst = this.getObjectInstance(id);
      if (inst) this.selectedObjectCatalogId = inst.defId;
      if (this.renderer && this.renderer.renderObjectInstances) this.renderer.renderObjectInstances();
      if (this.ui && this.ui.refreshObjects) this.ui.refreshObjects();
    },
    addObjectDef(def) {
      this.objects.catalog.push(def);
      if (!this.selectedObjectCatalogId) this.selectedObjectCatalogId = def.id;
      this.markDirty();
      this.refreshAll();
      return def;
    },
    removeObjectDef(id) {
      const i = this.objects.catalog.findIndex(o => o.id === id);
      if (i < 0) return;
      const def = this.objects.catalog[i];
      const removedInstances = this.objects.instances.filter(it => it.defId === id);
      const doApply = () => {
        this.objects.catalog = this.objects.catalog.filter(o => o.id !== id);
        this.objects.instances = this.objects.instances.filter(it => it.defId !== id);
        if (this.selectedObjectCatalogId === id) this.selectedObjectCatalogId = this.objects.catalog[0] ? this.objects.catalog[0].id : null;
        if (this.selectedObjectInstanceId && !this.getObjectInstance(this.selectedObjectInstanceId)) this.selectedObjectInstanceId = null;
      };
      const undoApply = () => {
        if (!this.objects.catalog.find(o => o.id === id)) this.objects.catalog.splice(Math.min(i, this.objects.catalog.length), 0, def);
        for (const inst of removedInstances) {
          if (!this.objects.instances.find(it => it.id === inst.id)) this.objects.instances.push(inst);
        }
        this.selectedObjectCatalogId = id;
      };
      doApply();
      this.history.push({ type: 'object-def-delete', do: doApply, undo: undoApply });
      this.markDirty();
      this.refreshAll();
    },
    addObjectInstanceAt(defId, x, y) {
      const def = this.getObjectDef(defId);
      if (!def) return null;
      const inst = { id: this.nextObjectInstanceId(), defId: defId, x: Math.round(x), y: Math.round(y) };
      const doApply = () => { if (!this.objects.instances.find(i => i.id === inst.id)) this.objects.instances.push(inst); };
      const undoApply = () => { const i = this.objects.instances.findIndex(i => i.id === inst.id); if (i >= 0) this.objects.instances.splice(i, 1); };
      doApply();
      this.history.push({ type: 'object-instance', do: doApply, undo: undoApply });
      this.markDirty();
      this.refreshAll();
      return inst;
    },
    removeObjectInstance(id) {
      const inst = this.getObjectInstance(id);
      if (!inst) return;
      const old = inst;
      const doApply = () => { this.objects.instances = this.objects.instances.filter(i => i.id !== id); };
      const undoApply = () => { if (!this.objects.instances.find(i => i.id === id)) this.objects.instances.push(old); };
      doApply();
      this.history.push({ type: 'object-instance', do: doApply, undo: undoApply });
      this.markDirty();
      this.refreshAll();
    },

    updateObjectDef(id, patch, opts = {}) {
      const def = this.getObjectDef(id);
      if (!def) return;
      const changes = { ...patch };
      if (Object.prototype.hasOwnProperty.call(changes, 'width') ||
          Object.prototype.hasOwnProperty.call(changes, 'height') ||
          Object.prototype.hasOwnProperty.call(changes, 'collisionBox')) {
        changes.collisionBox = this.normalizeCollisionBox({ ...def, ...changes });
      }
      const keys = Object.keys(changes).filter(k => JSON.stringify(def[k]) !== JSON.stringify(changes[k]));
      if (!keys.length) return;
      const before = {};
      for (const k of keys) before[k] = def[k];
      const after = {};
      for (const k of keys) after[k] = changes[k];
      const apply = (values) => {
        Object.assign(def, values);
        if (values.dataUrl !== undefined && this.renderer && this.renderer.clearObjectTextureCache) {
          this.renderer.clearObjectTextureCache();
        }
        if (opts.markDirty !== false) this.markDirty();
        if (opts.refresh !== false) this.refreshAll();
      };
      apply(after);
      if (opts.history !== false) {
        this.history.push({
          type: 'object-def-edit',
          do: () => apply(after),
          undo: () => apply(before),
        });
      }
    },

    updateObjectInstance(id, patch, opts = {}) {
      const inst = this.getObjectInstance(id);
      if (!inst) return;
      const keys = Object.keys(patch).filter(k => JSON.stringify(inst[k]) !== JSON.stringify(patch[k]));
      if (!keys.length) return;
      const before = {};
      for (const k of keys) before[k] = inst[k];
      const after = {};
      for (const k of keys) after[k] = patch[k];
      const apply = (values) => {
        Object.assign(inst, values);
        if (opts.markDirty !== false) this.markDirty();
        if (opts.refresh !== false) this.refreshAll();
      };
      apply(after);
      if (opts.history !== false) {
        this.history.push({
          type: 'object-instance-edit',
          do: () => apply(after),
          undo: () => apply(before),
        });
      }
    },

    // ---- rule tiles ----
    nextRuleTileId() { return 'rt_' + (this._ruleTileIdSeq++); },
    nextRuleId() { return 'rr_' + (this._ruleIdSeq++); },
    getRuleTiles() { return (this.ruleTiles && Array.isArray(this.ruleTiles.tiles)) ? this.ruleTiles.tiles : []; },
    getSelectedRuleTile() { return (typeof getRuleTileById === 'function') ? getRuleTileById(this, this.ruleTiles && this.ruleTiles.selectedId) : null; },
    getPaintRuleTile() { return (typeof getActivePaintRuleTile === 'function') ? getActivePaintRuleTile(this) : null; },
    setRuleTileSelection(id) {
      this.ruleTiles.selectedId = id || null;
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
    },
    setRuleTilePaint(id) {
      this.ruleTiles.paintId = id || null;
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
      const rt = this.getPaintRuleTile();
      this.setStatus(rt ? `Pintando con Rule Tile: ${rt.name}` : 'Pintura normal (tile).');
    },
    toggleRuleTilePaint(id) {
      this.setRuleTilePaint(this.ruleTiles.paintId === id ? null : id);
    },
    addRuleTile(name) {
      const rt = normalizeRuleTile({
        id: this.nextRuleTileId(),
        name: name || `Rule Tile ${this.getRuleTiles().length + 1}`,
        defaultTileId: this.selectedTile >= 0 ? this.selectedTile : -1,
        rules: [],
      });
      this.ruleTiles.tiles.push(rt);
      this.ruleTiles.selectedId = rt.id;
      if (!this.ruleTiles.paintId) this.ruleTiles.paintId = rt.id;
      this.markDirty();
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
      this.setStatus(`Rule Tile creado: ${rt.name}`);
      return rt;
    },
    removeRuleTile(id) {
      const idx = this.getRuleTiles().findIndex(t => t.id === id);
      if (idx < 0) return;
      const [removed] = this.ruleTiles.tiles.splice(idx, 1);
      if (this.ruleTiles.selectedId === id) this.ruleTiles.selectedId = this.ruleTiles.tiles[0] ? this.ruleTiles.tiles[0].id : null;
      if (this.ruleTiles.paintId === id) this.ruleTiles.paintId = null;
      const size = this.mapWidth * this.mapHeight;
      for (const layer of this.layers) {
        if (!Array.isArray(layer.ruleMap) || layer.ruleMap.length !== size) continue;
        for (let i = 0; i < size; i++) if (layer.ruleMap[i] === id) layer.ruleMap[i] = '';
      }
      this.markDirty();
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
      this.setStatus(`Rule Tile eliminado: ${removed.name}`);
    },
    duplicateRuleTile(id) {
      const src = getRuleTileById(this, id);
      if (!src) return null;
      const copy = normalizeRuleTile(JSON.parse(JSON.stringify(src)));
      copy.id = this.nextRuleTileId();
      copy.name = src.name + ' copia';
      copy.rules = copy.rules.map(r => ({ ...r, id: this.nextRuleId() }));
      this.ruleTiles.tiles.push(copy);
      this.ruleTiles.selectedId = copy.id;
      this.markDirty();
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
      return copy;
    },
    updateRuleTile(id, patch) {
      const rt = getRuleTileById(this, id);
      if (!rt) return;
      Object.assign(rt, patch);
      this.markDirty();
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
    },
    addRuleToTile(tileId) {
      const rt = getRuleTileById(this, tileId);
      if (!rt) return null;
      const rule = { id: this.nextRuleId(), outputTileId: this.selectedTile >= 0 ? this.selectedTile : (rt.defaultTileId ?? -1), pattern: createEmptyRulePattern() };
      rt.rules.push(rule);
      this.markDirty();
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
      return rule;
    },
    removeRuleFromTile(tileId, ruleId) {
      const rt = getRuleTileById(this, tileId);
      if (!rt) return;
      rt.rules = rt.rules.filter(r => r.id !== ruleId);
      this.markDirty();
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
    },
    moveRuleInTile(tileId, ruleId, dir) {
      const rt = getRuleTileById(this, tileId);
      if (!rt) return;
      const i = rt.rules.findIndex(r => r.id === ruleId);
      const ni = i + dir;
      if (i < 0 || ni < 0 || ni >= rt.rules.length) return;
      const [item] = rt.rules.splice(i, 1);
      rt.rules.splice(ni, 0, item);
      this.markDirty();
      if (this.ui && this.ui.refreshRuleTiles) this.ui.refreshRuleTiles();
    },

    // ---- reference image (guía, no se exporta) ----
    setReferenceImage(img, name, dataUrl = null) {
      this.reference.image = img;
      this.reference.name = name || 'referencia.png';
      this.reference.width = img.width;
      this.reference.height = img.height;
      if (this.reference.x === 0 && this.reference.y === 0) {
        // leave at 0,0
      }
      if (dataUrl) this.reference.dataUrl = dataUrl;
      else {
        try {
          const c = document.createElement('canvas');
          c.width = img.width; c.height = img.height;
          c.getContext('2d').drawImage(img, 0, 0);
          this.reference.dataUrl = c.toDataURL('image/png');
        } catch (e) { console.warn('No se pudo guardar la imagen de referencia:', e); }
      }
      this.markDirty();
      this.refreshAll();
    },
    clearReferenceImage() {
      this.reference.image = null;
      this.reference.name = '';
      this.reference.dataUrl = null;
      this.reference.width = 0;
      this.reference.height = 0;
      this.markDirty();
      this.refreshAll();
    },

    // ---- tileset ----
    setTilesetImage(img, name, dataUrl = null) {
      this.tileset.image = img;
      this.tileset.name = name || 'tileset.png';
      this.tileset.columns = Math.max(1, Math.floor(img.width / this.tileSize));
      this.tileset.rows = Math.max(1, Math.floor(img.height / this.tileSize));
      this.tileset.tileCount = this.tileset.columns * this.tileset.rows;
      if (this.selectedTile >= this.tileset.tileCount) this.selectedTile = 0;
      if (dataUrl) this.tileset.dataUrl = dataUrl;
      else {
        try {
          const c = document.createElement('canvas');
          c.width = img.width; c.height = img.height;
          c.getContext('2d').drawImage(img, 0, 0);
          this.tileset.dataUrl = c.toDataURL('image/png');
        } catch (e) { console.warn('No se pudo guardar la textura:', e); }
      }
      this.markDirty();
      this.refreshAll();
    },

    // ---- misc ----
    setTool(tool) { this.currentTool = tool; if (this.ui) this.ui.refreshTool(); },
    setStatus(msg) { const el = document.getElementById('status-left'); if (el) el.textContent = msg; },
    _fileLabel() { return this.linkedFileName ? ` · ${this.linkedFileName}` : ''; },
    refreshFileStatus() {
      const el = document.getElementById('status-right');
      if (!el) return;
      const file = this.linkedFileName ? `Vinculado: ${this.linkedFileName}` : 'Sin archivo vinculado';
      el.textContent = this.dirty ? `Modificado${this._fileLabel()} (auto-guardado)` : `${file}`;
    },
    markDirty() { this.dirty = true; this.refreshFileStatus(); saveAutosave(this); },
    markSaved() { this.dirty = false; this.refreshFileStatus(); },

    refreshAll() {
      this.renderer?.renderAll();
      if (this.ui) this.ui.refreshAll();
      this.emit();
    },
  };

  editor.initMap(40, 30, false);
  editor.dirty = false;
  const sr = typeof document !== 'undefined' && document.getElementById('status-right');
  if (sr) sr.textContent = 'Sin cambios';
  return editor;
}

function clampInt(v, min, max) {
  v = parseInt(v, 10);
  if (Number.isNaN(v)) v = min;
  return Math.max(min, Math.min(max, v));
}

function resizeData(oldData, oldW, oldH, newW, newH) {
  const out = new Array(newW * newH).fill(-1);
  const mw = Math.min(oldW, newW);
  const mh = Math.min(oldH, newH);
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      out[y * newW + x] = oldData[y * oldW + x];
    }
  }
  return out;
}

Object.assign(window, { createEditor, clampInt, resizeData });