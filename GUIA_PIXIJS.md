# Guía: usar el JSON del editor en un juego con PixiJS

Esta guía explica cómo cargar y renderizar en PixiJS el mapa exportado por el editor (`mapa.json`).

## 1) Estructura del JSON

```json
{
  "version": 1,
  "tileSize": 32,
  "mapWidth": 40,
  "mapHeight": 30,
  "tileset": {
    "image": "tileset.png",
    "columns": 17,
    "rows": 23,
    "tileCount": 391,
    "tileWidth": 32,
    "tileHeight": 32
  },
  "layers": [
    {
      "name": "floor",
      "type": "tile",
      "visible": true,
      "locked": false,
      "opacity": 1,
      "overPlayer": false,
      "data": [130, 130, -1, ...]
    }
  ],
  "rooms": [
    { "id": "room_1", "name": "Habitación 1", "x": 2, "y": 3, "w": 8, "h": 6, "floorTile": 130, "type": "aula" }
  ],
  "objects": {
    "snapToGrid": true,
    "catalog": [
      {
        "id": "obj_1",
        "name": "silla",
        "category": "Muebles",
        "dataUrl": "data:image/png;base64,...",
        "width": 16,
        "height": 24,
        "collisionBox": { "enabled": true, "x": 3, "y": 6, "w": 10, "h": 12 }
      }
    ],
    "instances": [
      { "id": "objinst_1", "defId": "obj_1", "x": 96, "y": 64, "scale": 1.5, "rotation": 90, "opacity": 0.5, "zIndex": 64 },
      { "id": "objinst_2", "defId": "obj_1", "x": 128, "y": 96, "scale": 1, "rotation": 0, "opacity": 1, "zIndex": 96 }
    ]
  },
  "collision": {
    "blockedLayers": ["walls", "wall_front"],
    "blockedTiles": [],
    "map": [0, 1, 1, 0, ...]
  },
  "autotile": { ... }
}
```

### Campos importantes

- `tileSize`: tamaño del tile en píxeles (32).
- `mapWidth` / `mapHeight`: tamaño del mapa en tiles.
- `tileset.image`: nombre/ruta de la imagen del tileset (la imagen **no** va embebida en el JSON).
- `tileset.columns` / `rows`: columnas y filas del tileset.
- `layers[].data`: arreglo plano de tamaño `mapWidth * mapHeight`.
  - Índice del array: `index = y * mapWidth + x`
  - Valor: ID del tile, o `-1` si está vacío.
- `layers[].overPlayer`: si es `true`, esa capa debe dibujarse **por encima del jugador** (ej. `wall_top`).
- `rooms[]`: metadata de habitaciones (coordenadas en tiles). Útil para lógica del juego (spawn, nombre de zona, etc.). `rooms[].type` es opcional (`aula`, `baño`, `subida`, `bajada`).
- `objects.snapToGrid`: preferencia del editor (al colocar/arrastrar); el juego no la necesita.
- `objects.catalog[]`: definiciones de PNG. `dataUrl` viene embebido en el JSON, `width`/`height` son el tamaño original en píxeles, `name`/`category` son libres.
- `objects.catalog[].collisionBox`: **una** caja por definición (`enabled`, `x`, `y`, `w`, `h` en píxeles locales del PNG). Todas las instancias con el mismo `defId` la heredan; si `enabled` es `false`, no colisiona.
- `objects.instances[]`: colocaciones. `x`/`y` son píxeles del mundo (no tiles). Muchas instancias pueden apuntar al mismo `defId`.
- `scale`, `rotation` (grados), `opacity` (0-1) y `zIndex` (profundidad; por defecto `y`) son editables por instancia.
- `collision.map`: arreglo plano 0/1 (`1` = bloqueado). Listo para colisiones por grilla.
- `autotile`: configuración del editor (normalmente no hace falta en el juego).

## 2) Fórmula de recorte del tileset

Cada `tileId` se convierte a coordenadas dentro de la imagen del tileset:

```js
const col = tileId % tileset.columns;
const row = Math.floor(tileId / tileset.columns);
const sx = col * tileSize; // píxeles en la imagen
const sy = row * tileSize;
```

## 3) Ejemplo completo (PixiJS v8)

```js
import { Application, Assets, Container, Rectangle, Sprite, Texture } from 'pixi.js';

async function loadLevel(mapUrl) {
  // 1. Cargar JSON
  const map = await (await fetch(mapUrl)).json();

  // 2. Cargar textura del tileset
  //    (ajusta la ruta si tileset.image es relativo a otra carpeta)
  const baseTexture = await Assets.load(map.tileset.image);

  const tileSize = map.tileSize;
  const cols = map.tileset.columns;
  const mapW = map.mapWidth;
  const mapH = map.mapHeight;

  // Cache de texturas por tileId
  const textureCache = new Map();
  function textureFor(tileId) {
    if (tileId < 0) return null;
    if (textureCache.has(tileId)) return textureCache.get(tileId);

    const col = tileId % cols;
    const row = Math.floor(tileId / cols);
    const frame = new Rectangle(col * tileSize, row * tileSize, tileSize, tileSize);
    const tex = new Texture({ source: baseTexture.source, frame });
    textureCache.set(tileId, tex);
    return tex;
  }

  // 3. Crear app Pixi
  const app = new Application();
  await app.init({
    width: mapW * tileSize,
    height: mapH * tileSize,
    background: '#222222',
  });
  document.body.appendChild(app.canvas);

  // 4. Contenedores
  const world = new Container();
  const belowPlayer = new Container(); // capas normales
  const abovePlayer = new Container(); // capas overPlayer (ej. wall_top)
  world.addChild(belowPlayer);
  world.addChild(abovePlayer);
  app.stage.addChild(world);

  // 5. Renderizar capas
  for (const layer of map.layers) {
    if (layer.type !== 'tile') continue;

    const layerContainer = new Container();
    layerContainer.label = layer.name;
    layerContainer.visible = layer.visible !== false;
    layerContainer.alpha = layer.opacity ?? 1;

    const data = layer.data;
    for (let y = 0; y < mapH; y++) {
      for (let x = 0; x < mapW; x++) {
        const tileId = data[y * mapW + x];
        if (tileId === -1) continue;

        const tex = textureFor(tileId);
        if (!tex) continue;

        const sprite = new Sprite(tex);
        sprite.x = x * tileSize;
        sprite.y = y * tileSize;
        sprite.width = tileSize;
        sprite.height = tileSize;
        layerContainer.addChild(sprite);
      }
    }

    // Capas que van por encima del jugador (ej. wall_top)
    if (layer.overPlayer) abovePlayer.addChild(layerContainer);
    else belowPlayer.addChild(layerContainer);
  }

  // 6. Objetos PNG libres (una textura por definición, un sprite por instancia)
  const objectTextures = new Map();
  for (const def of map.objects?.catalog || []) {
    objectTextures.set(def.id, await Assets.load(def.dataUrl));
  }

  const objects = new Container();
  objects.sortableChildren = true;
  for (const inst of map.objects?.instances || []) {
    const def = (map.objects?.catalog || []).find(o => o.id === inst.defId);
    const tex = objectTextures.get(inst.defId);
    if (!def || !tex) continue;

    const sprite = new Sprite(tex);
    const scale = inst.scale ?? 1;
    sprite.x = inst.x;          // píxeles del mundo, sin grilla
    sprite.y = inst.y;
    sprite.width = (def.width || tex.width) * scale;
    sprite.height = (def.height || tex.height) * scale;
    sprite.rotation = ((inst.rotation || 0) * Math.PI) / 180;
    sprite.alpha = inst.opacity ?? 1;
    sprite.zIndex = inst.zIndex ?? inst.y;
    objects.addChild(sprite);
  }

  // Si querés profundidad 3/4, meté este contenedor entre belowPlayer y abovePlayer
  // (sortableChildren dibuja por zIndex, que por defecto es y).
  world.addChild(objects);

  return { app, map, world, belowPlayer, abovePlayer, objects, textureCache };
}

loadLevel('mapa.json');
```

## 4) Dónde poner al jugador

El jugador debe insertarse entre `belowPlayer` y `abovePlayer`:

```js
const player = new Sprite(playerTexture);
player.x = 5 * map.tileSize;
player.y = 5 * map.tileSize;

// Importante: entre las capas de abajo y las de arriba
world.addChild(player); // o: world.addChildAt(player, world.getChildIndex(abovePlayer));
```

Orden recomendado:
1. `belowPlayer` (suelo, paredes base, decorado bajo)
2. jugador / NPCs / objetos
3. `abovePlayer` (`wall_top`, cosas que deben tapar al personaje)

Para un top-down 3/4 con profundidad real, además ordená entidades por `y`:

```js
world.children.sort((a, b) => (a.y + (a.zIndexOffset || 0)) - (b.y + (b.zIndexOffset || 0)));
```

(o usá un contenedor de entidades separado y ordenalo por `y` cada frame).

## 5) Colisiones (grilla)

El editor exporta `collision.map` como arreglo plano 0/1:

```js
function isBlocked(map, tileX, tileY) {
  if (tileX < 0 || tileY < 0 || tileX >= map.mapWidth || tileY >= map.mapHeight) return true;
  return map.collision.map[tileY * map.mapWidth + tileX] === 1;
}

// Ejemplo: mover jugador solo si el destino no está bloqueado
function canMoveToPixel(map, px, py) {
  const tx = Math.floor(px / map.tileSize);
  const ty = Math.floor(py / map.tileSize);
  return !isBlocked(map, tx, ty);
}
```

### Si querés calcular colisión manualmente

El JSON también incluye la configuración usada por el editor:

- `collision.blockedLayers`: nombres de capas que bloquean (ej. `["walls", "wall_front"]`).
- `collision.blockedTiles`: IDs de tiles que bloquean (en cualquier capa).

```js
function buildCollisionFromLayers(map) {
  const size = map.mapWidth * map.mapHeight;
  const out = new Array(size).fill(0);
  const blockedLayers = new Set(map.collision.blockedLayers || []);
  const blockedTiles = new Set(map.collision.blockedTiles || []);

  for (const layer of map.layers) {
    const layerBlocks = blockedLayers.has(layer.name);
    for (let i = 0; i < size; i++) {
      const id = layer.data[i];
      if (id === -1) continue;
      if (layerBlocks || blockedTiles.has(id)) out[i] = 1;
    }
  }
  return out;
}
```

## 6) Habitaciones (metadata)

`rooms` no es visual; es información útil para gameplay:

```js
for (const room of map.rooms) {
  console.log(room.name, room.x, room.y, room.w, room.h);
  // Ejemplo: detectar en qué habitación está el jugador
}

function getRoomAt(map, tileX, tileY) {
  return map.rooms.find(r =>
    tileX >= r.x && tileX < r.x + r.w &&
    tileY >= r.y && tileY < r.y + r.h
  );
}
```

## 7) Objetos PNG libres

Los objetos no pertenecen a ninguna capa de tiles. El editor permite colocarlos libremente o con **Snap a grilla** (múltiplos de `tileSize`), y arrastrarlos para moverlos:

- `objects.catalog`: una entrada por PNG cargado (con `dataUrl`, `name`, `category`, `width`, `height` y `collisionBox`).
- `objects.instances`: una entrada por colocación; `defId` indica qué PNG usar.
- Las coordenadas `x`/`y` son píxeles del mundo (esquina superior izquierda del sprite).
- Cada instancia define `scale`, `rotation`, `opacity` y `zIndex`.
- Hay **una sola caja de colisión por definición**, no por instancia: `collisionBox` usa píxeles locales del PNG y se transforma con `scale`/`rotation` de cada instancia.
- Para profundidad 3/4, ordená jugador, NPCs y objetos por `zIndex` (por defecto `y`).

```js
for (const def of map.objects.catalog) {
  console.log(def.category, def.name, def.width, def.height, def.collisionBox);
}
for (const inst of map.objects.instances) {
  console.log(inst.defId, inst.x, inst.y, inst.scale, inst.rotation, inst.opacity, inst.zIndex);
}

// Caja de colisión en coordenadas del mundo (AABB) para una instancia:
function objectCollisionRect(inst) {
  const def = (map.objects.catalog || []).find(o => o.id === inst.defId);
  const box = def?.collisionBox;
  if (!box || !box.enabled || !box.w || !box.h) return null;

  const s = inst.scale ?? 1;
  const angle = ((inst.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corners = [
    [box.x * s, box.y * s],
    [(box.x + box.w) * s, box.y * s],
    [(box.x + box.w) * s, (box.y + box.h) * s],
    [box.x * s, (box.y + box.h) * s],
  ].map(([lx, ly]) => ({
    x: inst.x + lx * cos - ly * sin,
    y: inst.y + lx * sin + ly * cos,
  }));

  const xs = corners.map(p => p.x);
  const ys = corners.map(p => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}
```

## 8) Coordenadas útiles

```js
const tileSize = map.tileSize;

// Tile -> píxel (esquina superior izquierda del tile)
const px = tileX * tileSize;
const py = tileY * tileSize;

// Píxel -> tile
const tx = Math.floor(px / tileSize);
const ty = Math.floor(py / tileSize);

// Centro de un tile
const cx = tileX * tileSize + tileSize / 2;
const cy = tileY * tileSize + tileSize / 2;
```

## 9) Recomendaciones de rendimiento

- Para mapas chicos/medianos (como los del editor), sprites individuales están bien.
- Para mapas grandes, usá `@pixi/tilemap` o un chunking propio.
- Cacheá las `Texture` por `tileId` (no crees una textura nueva por cada celda).
- No recrees todo el mapa cada frame; construí la escena una vez al cargar.
- Si hay capas estáticas, podés usar `cacheAsTexture` (según tu versión/uso de Pixi).

## 10) Notas específicas de este editor

- El tileset se referencia por nombre (`tileset.image`). Asegurate de que la ruta sea válida desde tu juego.
- `-1` significa celda vacía (no crear sprite).
- `wall_top` viene marcada con `overPlayer: true`: dibujala después del jugador.
- La pared trasera de las habitaciones ocupa 2 tiles de alto (fila superior en `wall_top`, inferior en `walls`); los bordes laterales/frontal son de 1 tile.
- El JSON exportado **no** incluye la imagen de guía del editor ni la textura embebida del autoguardado del tileset.
- Los PNG de `objects.catalog` **sí** van embebidos como `dataUrl` en el JSON exportado, junto con su `collisionBox`.
- `objects.snapToGrid` es solo preferencia del editor; no afecta el render en el juego.
- `collision.map` cubre tiles; la colisión de objetos se lee de `objects.catalog[].collisionBox` y se transforma por instancia.
- El campo `autotile` es metadata del editor; el juego no lo necesita para renderizar.
