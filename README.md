# Creador de Niveles (Interiores 3/4 Top-Down)

Editor web estático para crear interiores de edificios con tileset pixel art (32x32), capas, habitaciones con autorelleno de suelo/paredes y exportación a JSON compatible con PixiJS.

## Cómo ejecutar

Abrí `index.html` con doble clic. El proyecto es estático, usa scripts clásicos y carga PixiJS v8 desde CDN (necesitás conexión la primera vez; no hay build ni servidor obligatorio).

Opcionalmente también podés servirlo:

- **VS Code / Cursor**: extensión "Live Server" → abrir `index.html`.
- **Python** (si está instalado):
  ```bash
  python -m http.server 8080
  ```
  Luego abre `http://localhost:8080`.
- **Node** (si está instalado):
  ```bash
  npx serve .
  ```

## Uso

1. Carga un tileset PNG (tiles de 32x32).
2. Selecciona un tile en el panel izquierdo.
3. Elige herramienta:
   - **Pincel (B)**: pinta en la capa activa.
   - **Borrador (E)**: borra tiles.
   - **Rectángulo (R)**: rellena un área con el tile.
   - **Relleno (G)**: bucket fill.
   - **Cuentagotas (I / clic derecho / Alt+clic)**: toma un tile del mapa.
   - **Habitación (H)**: arrastra un rectángulo para crear una habitación.
   - **Habitación vacía (M)**: crea solo metadata, sin pintar tiles.
   - **Objeto (O)**: clic en vacío coloca una instancia; clic sobre un objeto lo selecciona y arrastrándolo lo movés.
4. Para objetos: escribe una **categoría**, carga un PNG en el panel "Objetos" y selecciónalo. Podés colocar muchas instancias del mismo PNG, arrastrarlas y editar sus datos (posición, escala, rotación, opacidad y Z) en el panel. Activá **Snap a grilla** si querés que colocación/arrastre se ajusten a tiles; `Alt` lo ignora momentáneamente.
5. Para la colisión de objetos: en la definición seleccionada activá **Activar colisión** y ajustá X/Y/Ancho/Alto (o **Ajustar a imagen**). Es **una sola caja por objeto del catálogo** y la heredan todas sus instancias. El checkbox **Ver cajas de colisión** muestra/oculta la vista previa en el canvas.
6. Configura el mapeo de autotile (panel "Autotile / Paredes"): selecciona un rol y haz clic en el tileset para asignarle un tile. Luego crea habitaciones.
7. Para los Rule Tiles (panel "Rule Tiles"): creá un set, definí su tile por defecto y reglas 3x3 (`cualquiera` / `este set` / `no este set`), y activá **Usar para pintar**. Al pintar, el tile de cada celda se resuelve según sus 8 vecinos; varios sets pueden convivir en la misma capa. Con **Exportar** descargás solo los sets (para reutilizarlos en otro mapa) y con **Importar** los traés de un JSON.
8. Ajusta capas (visibilidad, bloqueo, opacidad, orden).
9. Exporta a JSON.

## Controles

- Rueda del mouse: zoom
- Espacio + arrastrar / botón medio: mover cámara
- Clic derecho o Alt+clic: cuentagotas
- `Ctrl+Z`: deshacer
- `Ctrl+Y` o `Ctrl+Shift+Z`: rehacer
- `B/E/R/G/I/H/M/O`: cambiar herramienta
- `Alt` + clic/arrastre con Objeto: ignorar snap a grilla

## Guardado automático

El editor guarda automáticamente en `localStorage`:

- el mapa completo (capas, habitaciones, colisión, autotile, rule tiles y objetos),
- **la textura del tileset embebida** como data URL (para que no haya que volver a cargarla al reiniciar),
- **los PNG de objetos embebidos** como data URL (catálogo + instancias y su escala/rotación/opacidad/Z),
- el modo **Snap a grilla** de objetos,
- el preset seleccionado, el tile de suelo, la herramienta activa y los toggles de grilla/IDs;
- los **Rule Tiles** (sets, reglas 3x3 y cuál está activo para pintar) y la propiedad `ruleMap` por capa.

Al abrir de nuevo, todo se restaura. Si la imagen es muy grande y supera la cuota de `localStorage`, se guarda la configuración pero no la textura (habrá que volver a cargarla).

El JSON exportado para el juego no incluye la textura embebida del tileset (solo `tileset.image`), pero **sí incluye los PNG de `objects.catalog` como data URL** para poder dibujarlos directamente.

## Formato JSON (resumen)

```json
{
  "version": 1,
  "tileSize": 32,
  "mapWidth": 40,
  "mapHeight": 30,
  "tileset": { "image": "tileset.png", "columns": 8, "rows": 16, "tileWidth": 32, "tileHeight": 32 },
  "layers": [
    { "name": "floor", "type": "tile", "visible": true, "locked": false, "opacity": 1, "overPlayer": false,
      "data": [0, 0, -1, ...],
      "ruleMap": ["rt_1", "", "", ...] }
  ],
  "rooms": [
    { "id": "room_1", "name": "Cocina", "x": 2, "y": 3, "w": 8, "h": 6, "floorTile": 12, "type": "aula" }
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
  "autotile": { "scheme": "bit4", "roles": { "top_wall": 10, "front_upper": 20, "front_lower": 28, ... } },
  "ruleTiles": {
    "selectedId": "rt_1",
    "paintId": "rt_1",
    "tiles": [
      {
        "id": "rt_1",
        "name": "suelo con borde",
        "defaultTileId": 10,
        "rules": [
          {
            "id": "rr_1",
            "outputTileId": 11,
            "pattern": ["any", "any", "any", "any", "any", "this", "any", "any", "any"]
          }
        ]
      }
    ]
  }
}
```

- `data` es un arreglo plano indexado por `y * mapWidth + x`.
- `-1` = celda vacía.
- Índice de tile: `id = row * columns + col`.
- Coordenadas de tile en la imagen: `sx = (id % columns) * 32`, `sy = Math.floor(id / columns) * 32`.
- `objects.snapToGrid`: preferencia del editor; al colocar/arrastrar ajusta a múltiplos de `tileSize` (`Alt` lo bypassea).
- `objects.catalog`: definiciones de PNG (`dataUrl`, `name`, `category`, `width`, `height`) y **una** `collisionBox` por definición (`enabled`, `x`, `y`, `w`, `h` en píxeles locales del PNG). Todas las instancias usan esa misma caja, transformada por su `scale`/`rotation`.
- `objects.instances`: posiciones en **píxeles del mundo** (`x`, `y`), sin alinear a la grilla salvo que actives snap. Varias instancias pueden compartir el mismo `defId`.
- Cada instancia admite `scale`, `rotation` (grados), `opacity` (0-1) y `zIndex` (profundidad 3/4; por defecto `y`).
- `ruleTiles`: sets de reglas. `pattern` tiene 9 estados en orden `NW, N, NE, W, C, E, SW, S, SE`; el centro (`C`) se ignora. Cada estado es `any` (cualquiera), `this` (celda generada por ese set) o `notThis`. `defaultTileId` se usa cuando ninguna regla coincide. Se evalúan en orden y gana la primera que matchea.
- `layers[].ruleMap` (opcional): arreglo paralelo a `data` con el `id` del set que gobierna cada celda (`""` = sin dueño). Solo se exporta cuando hay valores. Un consumidor que solo lee `layers[].data` sigue funcionando igual; `ruleMap` existe para seguir editando los rule tiles. Al borrar un set se limpia su ownership. Pintar normalmente también limpia el dueño de la celda y recalcula los vecinos gobernados.

## Importar / exportar Rule Tiles (set aislado)

El panel **Rule Tiles** tiene botones **Exportar** e **Importar** para reutilizar un set en otro mapa sin arrastrar el mapa completo.

**Exportar** descarga un archivo (por defecto `rule-tiles.json`) con este formato:

```json
{
  "format": "creador-ruletiles",
  "version": 1,
  "tileset": { "image": "tileset.png", "columns": 8, "rows": 8, "tileWidth": 32, "tileHeight": 32 },
  "ruleTiles": {
    "selectedId": "rt_1",
    "paintId": null,
    "tiles": [ { "id": "rt_1", "name": "suelo con borde", "defaultTileId": 10, "rules": [ "..." ] } ]
  }
}
```

Incluye **solo las definiciones de reglas** y una referencia informativa al tileset: no incluye `layers`, `ruleMap`, ni la imagen PNG embebida. `paintId` se fuerza a `null` para que importar no active la pintura.

**Importar** acepta ese archivo standalone y también un JSON de mapa completo (extrae `data.ruleTiles`). Siempre se pregunta cómo proceder:

- **Fusionar (IDs nuevos):** agrega los sets con IDs regenerados (`rt_N` / `rr_N`), conservando los sets ya presentes y el `ruleMap` existente.
- **Reemplazar todo:** conserva los IDs importados, descarta los sets actuales y limpia `ruleMap` (`fill('')`) porque esos dueños ya no existen.
- **Cancelar:** no modifica nada.

Si el tileset difiere (nombre, columnas o filas, o el mapa destino no tiene textura cargada), se muestra un aviso y se importa **tal cual**: no hay remapeo de IDs de tile ni PNG embebido, así que puede que las imágenes no coincidan. Tras importar se selecciona el primer set importado, pero **no** se activa la pintura. La importación no entra en `Ctrl+Z`, igual que crear o borrar sets.

## Cargar en PixiJS (ejemplo)

```js
import { Application, Assets, Sprite, Container, Rectangle, Texture } from 'pixi.js';

const map = await (await fetch('mapa.json')).json();
const baseTex = await Assets.load(map.tileset.image);
const tileSize = map.tileSize;
const cols = map.tileset.columns;

function textureFor(id) {
  const x = (id % cols) * tileSize;
  const y = Math.floor(id / cols) * tileSize;
  return new Texture({ source: baseTex.source, frame: new Rectangle(x, y, tileSize, tileSize) });
}

const app = new Application();
await app.init({ width: map.mapWidth * tileSize, height: map.mapHeight * tileSize });
document.body.appendChild(app.canvas);

for (const layer of map.layers) {
  const c = new Container();
  c.visible = layer.visible;
  c.alpha = layer.opacity;
  for (let y = 0; y < map.mapHeight; y++) {
    for (let x = 0; x < map.mapWidth; x++) {
      const id = layer.data[y * map.mapWidth + x];
      if (id < 0) continue;
      const s = new Sprite(textureFor(id));
      s.x = x * tileSize;
      s.y = y * tileSize;
      c.addChild(s);
    }
  }
  app.stage.addChild(c);
}

// Objetos libres (PNG embebido): una textura por definición, un sprite por instancia
const objectTextures = new Map();
for (const def of map.objects?.catalog || []) {
  objectTextures.set(def.id, await Assets.load(def.dataUrl));
}
const objectsContainer = new Container();
for (const inst of map.objects?.instances || []) {
  const def = (map.objects.catalog || []).find(o => o.id === inst.defId);
  const tex = objectTextures.get(inst.defId);
  if (!def || !tex) continue;
  const sprite = new Sprite(tex);
  const scale = inst.scale ?? 1;
  sprite.x = inst.x;
  sprite.y = inst.y;
  sprite.width = (def.width || tex.width) * scale;
  sprite.height = (def.height || tex.height) * scale;
  sprite.rotation = ((inst.rotation || 0) * Math.PI) / 180;
  sprite.alpha = inst.opacity ?? 1;
  sprite.zIndex = inst.zIndex ?? inst.y;
  objectsContainer.addChild(sprite);
}
objectsContainer.sortableChildren = true; // dibuja por zIndex/y
app.stage.addChild(objectsContainer); // o insertalo según profundidad (y)
```

## Notas 3/4 Top-Down

- Las habitaciones se dibujan como rectángulos en grilla.
- El borde inferior de la habitación usa **cara frontal de 2 tiles** (`front_upper` + `front_lower`) en la capa `wall_front`.
- Los bordes superior/laterales usan 1 tile (capas `walls` / `wall_top`).
- El mapeo de piezas es configurable para adaptarse a cualquier tileset/esquema.
- La capa `wall_top` se marca con `overPlayer: true` para que tu juego la dibuje por encima del personaje.
- Los objetos no usan capas ni grilla: ubicalos por `y` junto a jugadores/NPCs si querés profundidad 3/4.
- La colisión de tiles se exporta como `collision.map` (0/1); la colisión de objetos va en `objects.catalog[].collisionBox` (una caja por definición).
- `ruleTiles` / `layers[].ruleMap` son metadatos del editor: para renderizar el mapa alcanza con `layers[].data`, así que el ejemplo de carga no necesita cambios.
