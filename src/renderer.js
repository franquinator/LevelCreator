const pixi = window.PIXI;

async function createRenderer(editor) {
  const viewportEl = document.getElementById('viewport');

  const app = new pixi.Application();
  await app.init({
    resizeTo: viewportEl,
    backgroundAlpha: 0,
    antialias: false,
    roundPixels: true,
  });
  viewportEl.appendChild(app.canvas);
  app.canvas.style.imageRendering = 'pixelated';

  const world = new pixi.Container();
  app.stage.addChild(world);

  const referenceContainer = new pixi.Container();
  const referenceSprite = new pixi.Sprite();
  referenceSprite.visible = false;
  referenceContainer.addChild(referenceSprite);

  const layersContainer = new pixi.Container();
  const gridGfx = new pixi.Graphics();
  const roomsGfx = new pixi.Graphics();
  const roomLabels = new pixi.Container();
  const overlayGfx = new pixi.Graphics(); // hover / placement preview
  const objectContainer = new pixi.Container(); // free objects (not grid-anchored)
  objectContainer.sortableChildren = true;
  const objectCollisionGfx = new pixi.Graphics();
  const objectSelectionGfx = new pixi.Graphics();

  world.addChild(referenceContainer);
  world.addChild(layersContainer);
  world.addChild(gridGfx);
  world.addChild(roomsGfx);
  world.addChild(roomLabels);
  world.addChild(overlayGfx);
  world.addChild(objectContainer);
  world.addChild(objectCollisionGfx);
  world.addChild(objectSelectionGfx);

  const layerContainers = new Map(); // layerName -> Container

  // Camera state
  const camera = { x: 20, y: 20, zoom: 1 };
  let isPanning = false;
  let panStart = null;
  let spaceDown = false;

  function applyCamera() {
    world.scale.set(camera.zoom);
    world.position.set(camera.x, camera.y);
    const zoomEl = document.getElementById('zoom-info');
    if (zoomEl) zoomEl.textContent = `Zoom: ${Math.round(camera.zoom * 100)}%`;
  }

  function screenToWorld(screenX, screenY) {
    const rect = app.canvas.getBoundingClientRect();
    const x = (screenX - rect.left - camera.x) / camera.zoom;
    const y = (screenY - rect.top - camera.y) / camera.zoom;
    return { x, y };
  }

  function worldToTile(wx, wy) {
    return {
      x: Math.floor(wx / editor.tileSize),
      y: Math.floor(wy / editor.tileSize),
    };
  }

  function centerView() {
    const vw = viewportEl.clientWidth;
    const vh = viewportEl.clientHeight;
    const mw = editor.mapWidth * editor.tileSize;
    const mh = editor.mapHeight * editor.tileSize;
    camera.zoom = Math.min(2, Math.max(0.25, Math.min((vw - 40) / mw, (vh - 40) / mh)));
    camera.x = Math.floor((vw - mw * camera.zoom) / 2);
    camera.y = Math.floor((vh - mh * camera.zoom) / 2);
    applyCamera();
  }

  // --- Texture cache ---
  let tilesetTexture = null;
  let tileTextures = new Map(); // id -> Texture
  const objectTextures = new Map(); // object def id -> Texture
  const objectImages = new Map();   // object def id -> HTMLImageElement

  function rebuildTilesetTextures() {
    tileTextures.clear();
    tilesetTexture = null;
    const img = editor.tileset.image;
    if (!img) return;
    const base = pixi.Texture.from(img);
    tilesetTexture = base;
    const { columns, rows, tileCount } = editor.tileset;
    const ts = editor.tileSize;
    for (let i = 0; i < tileCount; i++) {
      const col = i % columns;
      const row = Math.floor(i / columns);
      const frame = new pixi.Rectangle(col * ts, row * ts, ts, ts);
      tileTextures.set(i, new pixi.Texture({ source: base.source, frame }));
    }
  }

  function getTileTexture(id) {
    if (id < 0) return null;
    if (!tileTextures.has(id)) return null;
    return tileTextures.get(id);
  }

  // --- Layer rendering ---
  function ensureLayerContainers() {
    // Remove containers for deleted layers
    for (const [name, c] of layerContainers) {
      if (!editor.layers.find(l => l.name === name)) {
        c.destroy({ children: true });
        layerContainers.delete(name);
      }
    }
    // Ensure containers exist in correct order
    layersContainer.removeChildren();
    for (const layer of editor.layers) {
      let c = layerContainers.get(layer.name);
      if (!c) {
        c = new pixi.Container();
        c.label = layer.name;
        layerContainers.set(layer.name, c);
      }
      c.visible = layer.visible;
      c.alpha = layer.opacity;
      layersContainer.addChild(c);
    }
  }

  function renderLayer(layer) {
    let c = layerContainers.get(layer.name);
    if (!c) { ensureLayerContainers(); c = layerContainers.get(layer.name); }
    if (!c) return;
    c.removeChildren();
    c.visible = layer.visible;
    c.alpha = layer.opacity;
    const ts = editor.tileSize;
    const { mapWidth, mapHeight } = editor;
    const data = layer.data;
    for (let y = 0; y < mapHeight; y++) {
      for (let x = 0; x < mapWidth; x++) {
        const id = data[y * mapWidth + x];
        if (id < 0) continue;
        const tex = getTileTexture(id);
        if (!tex) {
          // draw placeholder colored rect for missing tile
          const g = new pixi.Graphics();
          g.rect(x * ts, y * ts, ts, ts).fill({ color: 0xff00ff, alpha: 0.35 });
          c.addChild(g);
          continue;
        }
        const spr = new pixi.Sprite(tex);
        spr.x = x * ts;
        spr.y = y * ts;
        spr.width = ts;
        spr.height = ts;
        c.addChild(spr);
      }
    }
  }

  function renderMap() {
    ensureLayerContainers();
    for (const layer of editor.layers) renderLayer(layer);
  }

  // --- Grid ---
  function renderGrid() {
    gridGfx.clear();
    if (!editor.showGrid) return;
    const ts = editor.tileSize;
    const w = editor.mapWidth * ts;
    const h = editor.mapHeight * ts;
    // background for map area
    gridGfx.rect(0, 0, w, h).fill({ color: 0x1a1a1a, alpha: 0.25 });
    // grid lines
    for (let x = 0; x <= editor.mapWidth; x++) {
      const px = x * ts;
      gridGfx.moveTo(px, 0).lineTo(px, h);
    }
    for (let y = 0; y <= editor.mapHeight; y++) {
      const py = y * ts;
      gridGfx.moveTo(0, py).lineTo(w, py);
    }
    gridGfx.stroke({ color: 0xffffff, alpha: 0.12, width: 1 });
    // border
    gridGfx.rect(0, 0, w, h).stroke({ color: 0x7fb3ff, alpha: 0.6, width: 2 });
  }

  // --- Rooms overlay ---
  function renderRooms() {
    roomsGfx.clear();
    roomLabels.removeChildren();
    if (!editor.showRooms) return;
    const ts = editor.tileSize;
    for (const room of editor.rooms) {
      const x = room.x * ts;
      const y = room.y * ts;
      const w = room.w * ts;
      const h = room.h * ts;
      const color = room.noTiles ? 0xffc857 : 0x4da3ff;
      roomsGfx.rect(x, y, w, h).fill({ color, alpha: 0.08 });
      roomsGfx.rect(x, y, w, h).stroke({ color, alpha: 0.9, width: 2 });

      const label = new pixi.Text({
        text: room.name || room.id,
        style: { fontSize: 12, fill: 0xffffff, fontFamily: 'Arial', fontWeight: 'bold', dropShadow: { alpha: 0.8, blur: 2, distance: 1 } }
      });
      label.x = x + 4;
      label.y = y + 4;
      label.alpha = 0.9;
      roomLabels.addChild(label);
    }
  }

  // --- Overlay (hover/preview) ---
  function drawHover(tileX, tileY) {
    overlayGfx.clear();
    if (!editor.inBounds(tileX, tileY)) return;
    const ts = editor.tileSize;
    overlayGfx.rect(tileX * ts, tileY * ts, ts, ts).stroke({ color: 0xffeb3b, alpha: 0.9, width: 2 });
  }

  function drawRectPreview(x0, y0, x1, y1, color = 0xffeb3b, fillAlpha = 0.1) {
    overlayGfx.clear();
    const ts = editor.tileSize;
    const rx = Math.min(x0, x1) * ts;
    const ry = Math.min(y0, y1) * ts;
    const rw = (Math.abs(x1 - x0) + 1) * ts;
    const rh = (Math.abs(y1 - y0) + 1) * ts;
    overlayGfx.rect(rx, ry, rw, rh).fill({ color, alpha: fillAlpha });
    overlayGfx.rect(rx, ry, rw, rh).stroke({ color, alpha: 0.9, width: 2 });
  }

  function clearOverlay() { overlayGfx.clear(); }

  function renderReference() {
    const ref = editor.reference;
    if (!ref || !ref.image || !ref.visible) {
      referenceSprite.visible = false;
      return;
    }
    try {
      const tex = pixi.Texture.from(ref.image);
      referenceSprite.texture = tex;
      referenceSprite.visible = true;
      referenceSprite.x = ref.x || 0;
      referenceSprite.y = ref.y || 0;
      referenceSprite.width = ref.width || ref.image.width;
      referenceSprite.height = ref.height || ref.image.height;
      referenceSprite.rotation = ((ref.rotation || 0) * Math.PI) / 180;
      referenceSprite.alpha = ref.opacity ?? 0.5;
    } catch (e) {
      referenceSprite.visible = false;
    }
  }

  function clearObjectTextureCache() {
    objectContainer.removeChildren();
    objectCollisionGfx.clear();
    objectSelectionGfx.clear();
    objectTextures.clear();
    objectImages.clear();
  }

  function getObjectTexture(def) {
    if (!def || !def.id || !def.dataUrl) return null;
    if (objectTextures.has(def.id)) return objectTextures.get(def.id);

    if (!objectImages.has(def.id)) {
      const img = new Image();
      objectImages.set(def.id, img);
      img.onload = () => {
        try {
          objectTextures.set(def.id, pixi.Texture.from(img));
          renderObjectInstances();
        } catch (e) {
          console.warn('No se pudo crear la textura del objeto:', def.name, e);
        }
      };
      img.onerror = () => console.warn('No se pudo cargar la imagen del objeto:', def.name);
      img.src = def.dataUrl;
    }
    return null; // se renderiza automáticamente cuando termina de cargar
  }

  function objectBounds(inst, def) {
    const scale = Number.isFinite(inst.scale) ? inst.scale : 1;
    return {
      x: inst.x || 0,
      y: inst.y || 0,
      w: (def && def.width ? def.width : 0) * scale,
      h: (def && def.height ? def.height : 0) * scale,
      rotation: ((inst.rotation || 0) * Math.PI) / 180,
    };
  }

  function transformObjectRect(inst, x, y, w, h) {
    const scale = Number.isFinite(inst.scale) ? inst.scale : 1;
    const angle = ((inst.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const lx = x * scale;
    const ly = y * scale;
    const lw = w * scale;
    const lh = h * scale;
    return [[lx, ly], [lx + lw, ly], [lx + lw, ly + lh], [lx, ly + lh]]
      .map(([px, py]) => ({
        x: (inst.x || 0) + px * cos - py * sin,
        y: (inst.y || 0) + px * sin + py * cos,
      }));
  }

  function flatPoints(points) {
    return points.flatMap(p => [p.x, p.y]);
  }

  function hitTestObject(wx, wy) {
    const instances = (editor.objects && editor.objects.instances) || [];
    for (let i = instances.length - 1; i >= 0; i--) {
      const inst = instances[i];
      const def = editor.getObjectDef ? editor.getObjectDef(inst.defId) : null;
      if (!def) continue;
      const b = objectBounds(inst, def);
      if (!b.w || !b.h) continue;
      const dx = wx - b.x;
      const dy = wy - b.y;
      const cos = Math.cos(-b.rotation);
      const sin = Math.sin(-b.rotation);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      if (lx >= 0 && lx <= b.w && ly >= 0 && ly <= b.h) return inst;
    }
    return null;
  }

  function drawObjectSelection() {
    objectSelectionGfx.clear();
    const inst = editor.getObjectInstance ? editor.getObjectInstance(editor.selectedObjectInstanceId) : null;
    if (!inst) return;
    const def = editor.getObjectDef ? editor.getObjectDef(inst.defId) : null;
    if (!def) return;
    const points = transformObjectRect(inst, 0, 0, def.width || 0, def.height || 0);
    objectSelectionGfx
      .poly(flatPoints(points))
      .stroke({ color: 0x4da3ff, width: 2 / camera.zoom });
    const hs = 3 / camera.zoom;
    for (const p of points) {
      objectSelectionGfx.rect(p.x - hs, p.y - hs, hs * 2, hs * 2).fill({ color: 0x4da3ff });
    }
  }

  function drawObjectCollisions() {
    objectCollisionGfx.clear();
    if (!editor.showObjectCollision) return;
    const instances = (editor.objects && editor.objects.instances) || [];
    for (const inst of instances) {
      const def = editor.getObjectDef ? editor.getObjectDef(inst.defId) : null;
      if (!def) continue;
      const box = editor.getObjectCollisionBox ? editor.getObjectCollisionBox(def.id) : def.collisionBox;
      if (!box || !box.enabled || !box.w || !box.h) continue;
      const points = transformObjectRect(inst, box.x || 0, box.y || 0, box.w, box.h);
      const selected = editor.selectedObjectInstanceId === inst.id;
      const color = selected ? 0xffd166 : 0xff5d73;
      objectCollisionGfx
        .poly(flatPoints(points))
        .fill({ color, alpha: selected ? 0.22 : 0.12 })
        .stroke({ color, width: (selected ? 2 : 1) / camera.zoom, alpha: selected ? 1 : 0.85 });
    }
  }

  function renderObjectInstances() {
    objectContainer.removeChildren();
    objectSelectionGfx.clear();
    if (!editor.objects || !Array.isArray(editor.objects.instances)) {
      drawObjectCollisions();
      return;
    }
    for (const inst of editor.objects.instances) {
      const def = editor.getObjectDef ? editor.getObjectDef(inst.defId) : null;
      const tex = getObjectTexture(def);
      if (!tex) continue;
      try {
        const sprite = new pixi.Sprite(tex);
        const scale = Number.isFinite(inst.scale) ? inst.scale : 1;
        sprite.x = inst.x || 0;
        sprite.y = inst.y || 0;
        sprite.width = (def.width || tex.width) * scale;
        sprite.height = (def.height || tex.height) * scale;
        sprite.rotation = ((inst.rotation || 0) * Math.PI) / 180;
        sprite.alpha = Number.isFinite(inst.opacity) ? inst.opacity : 1;
        sprite.zIndex = Number.isFinite(inst.zIndex) ? inst.zIndex : (inst.y || 0);
        objectContainer.addChild(sprite);
      } catch (e) {
        console.warn('No se pudo renderizar objeto:', def.name, e);
      }
    }
    drawObjectCollisions();
    drawObjectSelection();
  }

  function renderAll() {
    rebuildTilesetTextures();
    ensureLayerContainers();
    renderReference();
    renderMap();
    renderGrid();
    renderRooms();
    renderObjectInstances();
  }

  // --- Input: pan & zoom ---
  viewportEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = app.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const before = screenToWorld(e.clientX, e.clientY);
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    camera.zoom = Math.min(8, Math.max(0.1, camera.zoom * factor));
    camera.x = mx - before.x * camera.zoom;
    camera.y = my - before.y * camera.zoom;
    applyCamera();
  }, { passive: false });

  window.addEventListener('keydown', (e) => { if (e.code === 'Space') spaceDown = true; });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });

  // Middle mouse or space+left drag to pan
  app.canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 1 || (spaceDown && e.button === 0)) {
      isPanning = true;
      panStart = { x: e.clientX, y: e.clientY, camX: camera.x, camY: camera.y };
      app.canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (isPanning && panStart) {
      camera.x = panStart.camX + (e.clientX - panStart.x);
      camera.y = panStart.camY + (e.clientY - panStart.y);
      applyCamera();
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (isPanning) { isPanning = false; panStart = null; }
  });

  // Prevent context menu on canvas (we use right click for eyedropper)
  app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Cursor info
  app.canvas.addEventListener('pointermove', (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    const t = worldToTile(w.x, w.y);
    const el = document.getElementById('cursor-info');
    if (el) {
      if (editor.inBounds(t.x, t.y)) el.textContent = `Tile: (${t.x}, ${t.y})`;
      else el.textContent = `Tile: (-, -)`;
    }
  });

  // Initial camera
  centerView();

  return {
    app,
    camera,
    world,
    screenToWorld,
    worldToTile,
    renderAll,
    renderMap,
    renderLayer,
    renderGrid,
    renderRooms,
    renderObjectInstances,
    clearObjectTextureCache,
    hitTestObject,
    objectContainer,
    objectCollisionGfx,
    drawObjectCollisions,
    renderReference,
    drawHover,
    drawRectPreview,
    clearOverlay,
    rebuildTilesetTextures,
    centerView,
    applyCamera,
    get isPanning() { return isPanning; },
    get spaceDown() { return spaceDown; },
  };
}

window.createRenderer = createRenderer;