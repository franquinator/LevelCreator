# Creador de Niveles (Interiores 3/4 Top-Down)

Editor web estático para crear interiores de edificios con tileset pixel art (32x32), capas, habitaciones con autorelleno de suelo/paredes y exportación a JSON compatible con PixiJS.

## Cómo ejecutar

Como usa módulos ES (`<script type="module">`), debes abrirlo con un servidor local (no con doble clic en `index.html`).

Opciones rápidas:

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
4. Configura el mapeo de autotile (panel "Autotile / Paredes"): selecciona un rol y haz clic en el tileset para asignarle un tile. Luego crea habitaciones.
5. Ajusta capas (visibilidad, bloqueo, opacidad, orden).
6. Exporta a JSON.

## Controles

- Rueda del mouse: zoom
- Espacio + arrastrar / botón medio: mover cámara
- Clic derecho o Alt+clic: cuentagotas
- `Ctrl+Z`: deshacer
- `Ctrl+Y` o `Ctrl+Shift+Z`: rehacer
- `B/E/R/G/I/H`: cambiar herramienta

## Guardado automático

El editor guarda automáticamente en `localStorage`:

- el mapa completo (capas, habitaciones, colisión, autotile),
- **la textura del tileset embebida** como data URL (para que no haya que volver a cargarla al reiniciar),
- el preset seleccionado, el tile de suelo, la herramienta activa y los toggles de grilla/IDs.

Al abrir de nuevo, todo se restaura. Si la imagen es muy grande y supera la cuota de `localStorage`, se guarda la configuración pero no la textura (habrá que volver a cargarla).

El JSON exportado para el juego **no** incluye la textura embebida, solo la referencia `tileset.image`.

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
      "data": [0, 0, -1, ...] }
  ],
  "rooms": [
    { "id": "room_1", "name": "Cocina", "x": 2, "y": 3, "w": 8, "h": 6, "floorTile": 12 }
  ],
  "collision": {
    "blockedLayers": ["walls", "wall_front"],
    "blockedTiles": [],
    "map": [0, 1, 1, 0, ...]
  },
  "autotile": { "scheme": "bit4", "roles": { "top_wall": 10, "front_upper": 20, "front_lower": 28, ... } }
}
```

- `data` es un arreglo plano indexado por `y * mapWidth + x`.
- `-1` = celda vacía.
- Índice de tile: `id = row * columns + col`.
- Coordenadas de tile en la imagen: `sx = (id % columns) * 32`, `sy = Math.floor(id / columns) * 32`.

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
```

## Notas 3/4 Top-Down

- Las habitaciones se dibujan como rectángulos en grilla.
- El borde inferior de la habitación usa **cara frontal de 2 tiles** (`front_upper` + `front_lower`) en la capa `wall_front`.
- Los bordes superior/laterales usan 1 tile (capas `walls` / `wall_top`).
- El mapeo de piezas es configurable para adaptarse a cualquier tileset/esquema.
- La capa `wall_top` se marca con `overPlayer: true` para que tu juego la dibuje por encima del personaje.
- La colisión se exporta como `collision.map` (0/1) según capas/tiles configurados.
