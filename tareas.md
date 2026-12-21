# Tareas - Creador de Niveles (Interiores 3/4 Top-Down)

## Decisiones base
- [x] Confirmar stack: web estática con **PixiJS v8** (CDN/ESM, sin build)
- [x] Tamaño de tile: **32x32 px**
- [x] Vista: **3/4 top-down**
- [x] Paredes: **pared TRASERA (arriba) = 2 tiles de alto** (cara que mira a cámara, va en `wall_top` sobre el personaje), **bordes laterales y frontal (abajo) = 1 tile** — corregido a pedido del usuario
- [x] Exportación: **JSON compatible con PixiJS** (incluye colisión)

## 1. Esqueleto del proyecto
- [x] Crear `index.html` con layout (barra superior, panel tileset, viewport, panel capas/habitaciones)
- [x] Crear `styles.css` con estilos base de la UI
- [x] Crear estructura `src/` (`main.js`, `editor.js`, `renderer.js`, `ui.js`)
- [x] Integrar PixiJS v8 por CDN/UMD global + scripts clásicos (sin módulos ES → permite abrir `index.html` con doble clic; sin problema CORS de `file://`)

## 2. Viewport y mapa (PixiJS)
- [x] Inicializar aplicación Pixi y canvas en el contenedor central
- [x] Representar estado del mapa (ancho, alto, tileSize 32, capas)
- [x] Dibujar grilla sobre el mapa
- [x] Implementar zoom con rueda del mouse
- [x] Implementar paneo (espacio + arrastrar / botón medio)
- [x] Ajustar/redimensionar tamaño del mapa (nuevo mapa)

## 3. Tileset
- [x] Cargar imagen de tileset (PNG) desde archivo local
- [x] Calcular columnas/filas según tamaño de tile (32x32)
- [x] Mostrar panel de tileset con selección de tile
- [x] Mostrar tile seleccionado (preview) y su índice (`row * columns + col`)
- [x] Soporte para cambiar tileset manteniendo el mapa

## 4. Capas
- [x] Modelo de capas (`name`, `type`, `visible`, `locked`, `opacity`, `data`)
- [x] Crear capas por defecto: `floor`, `walls`, `wall_front`, `wall_top`, `decor`
- [x] Renderizar cada capa como contenedor Pixi en orden
- [x] UI de capas: seleccionar capa activa
- [x] UI de capas: crear, renombrar, eliminar
- [x] UI de capas: reordenar (arriba/abajo)
- [x] UI de capas: toggle visibilidad y bloqueo
- [x] UI de capas: control de opacidad
- [x] Marcar `wall_top` con `overPlayer: true` para el export

## 5. Herramienta pincel
- [x] Pintar tile seleccionado en la capa activa (click/arrastre)
- [x] Borrador (asignar `-1`)
- [x] Herramienta rectángulo de tiles (rellenar área arrastrando)
- [x] Herramienta relleno tipo bucket
- [x] Eyedropper (clic derecho / Alt+click) para tomar tile del mapa
- [x] Respetar capa bloqueada/oculta (no pintar si está bloqueada)

## 6. Deshacer / rehacer
- [x] Implementar historial de comandos (`history.js`)
- [x] Soportar undo/redo para pintado y borrado
- [x] Soportar undo/redo para operaciones compuestas (rectángulo, bucket, habitación)
- [x] Atajos: `Ctrl+Z` (deshacer) y `Ctrl+Y` / `Ctrl+Shift+Z` (rehacer)

## 7. Auto-tiling configurable
- [x] Definir estructura de preset de autotile (mapeo de roles -> índices de tile)
- [x] Implementar esquemas seleccionables: 4-bit (16), 8-bit/blob47 (47), RPGMaker-16, custom
- [x] Calcular bitmask según vecinos (N/E/S/W + diagonales según esquema)
- [x] Resolver pieza correcta según máscara y esquema (base implementada; blob47 simplificado por roles)
- [x] Soportar piezas para 3/4 top-down:
  - [x] Bordes superiores/traseros (1 tile)
  - [x] Cara frontal (2 tiles de alto: superior + inferior)
  - [x] Laterales (1 tile)
  - [x] Esquinas exteriores/interiores, T, cruces, extremos, aislado (según esquema/mapeo)
- [x] UI para elegir esquema de autotile
- [x] UI para mapear/cambiar piezas (picker desde tileset por cada rol)
- [x] Guardar/cargar preset de autotile en el proyecto (JSON/localStorage)
- [ ] Recalcular auto-tiling automáticamente al pintar paredes manualmente (pendiente: hoy se recalcula por colocación de habitación; falta hook en pincel para autotile en tiempo real)

## 8. Modo habitaciones (rectángulo + autorelleno)
- [x] Herramienta de habitación: dibujar rectángulo con mouse (snap a grilla)
- [x] Al soltar: crear entidad habitación (`id`, `name`, `x`, `y`, `w`, `h`, `floorTile`, `wallPreset`)
- [x] Autorrellenar suelo **solo en el interior** del rectángulo: los 4 bordes quedan para paredes (mínimo 3x3). Fix: el suelo ahora vive en `editor.roomFloorTile` (estado, no solo DOM), se sincroniza al seleccionar tile del tileset o al editar el campo, con preview visible y persistencia en autoguardado
- [x] Colocar paredes en perímetro según preset/esquema:
  - [x] Fila superior (ry-1 + ry) → pared trasera de **2 tiles** (arriba en `wall_top`, abajo en `walls`)
  - [x] Fila inferior (bottom) → borde frontal de **1 tile** (`wall_front`)
  - [x] Laterales → bordes laterales (1 tile)
  - [x] Esquinas → piezas de esquina correctas
- [x] Fusionar paredes al crear habitaciones contiguas (base por mapeo/colocación; mejorar con recalculo bitmask dinámico)
- [x] Renderizar overlay de habitación (rectángulo semitransparente + etiqueta)
- [x] UI de habitaciones: lista, seleccionar, renombrar, cambiar tipo/props, borrar
- [x] Permitir editar habitación (propiedades + re-aplicar) y recalcular suelo/paredes
- [x] Hacer que la creación/edición de habitación sea un solo paso de undo/redo

## 9. Colisión
- [x] Definir modelo de colisión (`blockedLayers`, `blockedTiles`, `map` 0/1)
- [x] Generar mapa de colisión a partir de capas/tiles bloqueados
- [x] Permitir configurar qué capas/tiles bloquean desde la UI
- [x] Incluir colisión en el JSON exportado

## 10. Exportar / Importar / Persistencia
- [x] Exportar mapa a JSON (formato PixiJS-friendly)
- [x] Importar JSON y reconstruir mapa/capas/habitaciones/autotile
- [x] Validación básica al importar (versión, dimensiones, datos)
- [x] Guardado automático en `localStorage`
- [x] Cargar último proyecto desde `localStorage`
- [x] Persistir **textura del tileset** embebida como data URL en el autoguardado (sin CORS, funciona con `file://`)
- [x] Persistir **preset de autotile**, tile de suelo, esquema, herramienta, tile seleccionado y toggles de UI
- [x] Fallback si `localStorage` se llena: guarda configuración sin la textura
- [x] Acción "Nuevo mapa" (con confirmación)

## 11. Pulido y UX
- [x] Atajos de teclado (herramientas, undo/redo)
- [x] Indicador de coordenada/tile bajo el cursor
- [x] Toggle de grilla y de overlays de habitaciones
- [x] Manejo de errores básico (tileset faltante, JSON inválido)
- [ ] Probar flujo completo manualmente (cargar tileset real → mapear roles → crear habitaciones → pintar detalles → exportar JSON)
- [x] Documentar en `README.md` el formato JSON y cómo cargarlo en PixiJS

## Análisis del tileset del usuario
- [x] Analizar `Room_Builder_free_32x32.png`: grilla 17x23 (544x736), 391 tiles; diagrama "room border/ceiling" en filas 0-3, 8 estilos de pared de 2 tiles de alto (filas 5-20), suelos en columna 11+.
- [x] Agregar preset "Room Builder" (pared roja IDs 85-111 + suelo cuadros 130) aplicable desde el panel con un clic.
- [x] Agregar toggle "Ver IDs en tileset" para navegar hojas grandes.

## Imagen de guía (fondo)
- [x] Cargar imagen de fondo/guía (PNG/JPG) desde el panel derecho
- [x] Posición (X/Y), tamaño (ancho/alto) y opacidad configurables
- [x] Toggle visible/bloquear y botones "Ajustar al mapa" / "Quitar"
- [x] Render detrás de capas y grilla (sigue cámara/zoom)
- [x] Fix: `bindReferenceUI` recibía `ui` pero no lo declaraba como parámetro (causaba `ReferenceError: ui is not defined`).
- [x] Toggle "Mantener proporción" para ancho/alto de la imagen de guía (aspect ratio lock).
- [x] Rotación de imagen de guía (campo en grados + botón +90°, persistida).
- [x] No se exporta al JSON del juego
- [x] Se guarda/restaura en autoguardado (localStorage) junto con la textura del tileset

## Vincular JSON (sesión)
- [x] Botones Abrir JSON / Guardar / Guardar como / Exportar copia
- [x] Guardar sobrescribe el archivo vinculado (File System Access API, Chrome/Edge)
- [x] Fallback: si no hay API/handle, se usa descarga con el nombre vinculado
- [x] Carga por input legado conserva nombre pero pide "Guardar como" para vincular
- [x] Estado en barra muestra archivo vinculado / modificado
- [x] Vínculo solo de sesión (no se persiste el handle)

## Campo Tipo
- [x] Campo "Tipo" por habitación, con valores sugeridos (aula, baño, subida, bajada) y default `aula`
- [x] Se muestra en la lista de habitaciones y se exporta en `rooms[].type`
- [x] Compatible con JSON anterior: si falta, se muestra vacío; undo/redo lo restaura
- [x] Verificado con Chrome headless: creación, edición, export y undo

## Habitaciones sin tiles
- [x] Nueva herramienta "Habitación vacía" (M): crea la región solo como metadata, sin pintar suelo ni paredes
- [x] Flag `noTiles` por habitación, persistido en JSON y autosave
- [x] Overlay amarillo para distinguir habitaciones de solo metadata
- [x] Checkbox "Solo metadata" en propiedades para convertir habitaciones en ambos sentidos sin borrar tiles existentes
- [x] Mínimo 1x1 para habitaciones de solo metadata (3x3 para las que pintan tiles)
- [x] Verificado con Chrome headless: crea sin tiles, undo/redo, conversión a habitación con tiles

## Borrado de habitaciones
- [x] Diálogo con 3 opciones al eliminar: borrar todo (habitación + tiles), borrar solo la habitación (conservar tiles) o cancelar
- [x] Ambas opciones son deshacibles/rehacibles con Ctrl+Z / Ctrl+Y
- [x] Verificado con Chrome headless: borrar solo conserva tiles, borrar todo limpia la grilla, undo restaura en ambos casos

## Objetos PNG libres
- [x] Herramienta "Objeto" (O) y botón de carga PNG en el panel de objetos
- [x] Campo "Categoría" aplicado al definir el objeto (default `General`)
- [x] Catálogo de definiciones (`id`, `name`, `category`, `dataUrl`, `width`, `height`)
- [x] Colocación clickeando el canvas (posición en píxeles del mundo, redondeada)
- [x] Múltiples instancias del mismo `defId` en posiciones distintas
- [x] Selección y **arrastre** de instancias en el canvas (un solo paso de undo/redo por movimiento)
- [x] Outline de selección para ver qué instancia está activa
- [x] Edición de definición: nombre, categoría, ancho/alto y "Reemplazar PNG" (con undo/redo)
- [x] Edición de instancia: X/Y, escala, rotación, opacidad y Z (con undo/redo)
- [x] **Una** caja de colisión por definición del catálogo (`enabled`, `x`, `y`, `w`, `h` en píxeles locales), heredada por todas sus instancias
- [x] UI de colisión: checkbox Activar, X/Y/Ancho/Alto, botón "Ajustar a imagen" y toggle "Ver cajas de colisión" (con undo/redo en la edición)
- [x] Vista previa en canvas de la caja transformada por `scale`/`rotation` de cada instancia
- [x] Export/import de `collisionBox` y compatibilidad con JSON anterior (sin el campo queda desactivada a imagen completa)
- [x] Modo **Snap a grilla** para colocar/arrastrar (múltiplos de `tileSize`), con `Alt` para ignorarlo
- [x] Lista de instancias con selección y eliminación (también deshacible/rehacible)
- [x] Render en Pixi con textura cacheada por definición, sprite por instancia y orden por `zIndex`/`y`
- [x] Export/import en `objects.catalog` e `objects.instances`, con PNG embebido en `dataUrl`
- [x] Persistencia en autoguardado (catálogo + instancias + data URLs)
- [x] Recuperación de secuencias de IDs al importar para no repetir `obj_N` / `objinst_N`
- [x] Verificado con Chrome headless: carga por input de archivo con categoría, 2 instancias por clic en canvas, sprites dibujados, export con 2 instancias y data URL, undo/redo, reimport y restauración desde `localStorage`
- [x] Verificado con Chrome headless: snap (100,50) → (96,64), arrastre con snap → (192,128) y undo/redo, `Alt` bypassea snap, edición de definición/instancia desde inputs, export/import de `scale`/`rotation`/`opacity`/`zIndex`/`snapToGrid` y restauración desde autosave
- [x] Verificado con Chrome headless: caja editada desde inputs `(4,5,10,8)`, compartida por 2 instancias, undo/redo, overlay activado/desactivado, rotación 45°, export/import, JSON antiguo sin `collisionBox`, clamp a límites de imagen y restauración desde autosave

## Rule Tiles (tipo Unity)
- [x] Panel izquierdo "Rule Tiles" con lista de sets y botón "+ Nuevo"
- [x] Editor 3x3 por regla con estados `any` / `this` / `notThis` (centro ignorado)
- [x] Un tile por regla, evaluados en orden; tile por defecto cuando no matchea ninguna regla
- [x] Motor de resolución que vuelve a calcular la celda pintada y sus 8 vecinos (y propaga hasta estabilizar)
- [x] `this` = cualquier tile generado por ese set (tile por defecto o salida de alguna regla), aunque no haya `ruleMap`
- [x] Varios sets pueden convivir en la misma capa: cada celda pintada guarda el dueño en `layer.ruleMap` (paralelo a `data`)
- [x] Al pintar un set al lado de otro, se recalculan las celdas del otro sin cambiar su dueño
- [x] Pintura normal/borrador limpian el dueño de la celda y recalculan vecinos gobernados
- [x] Integrado en pincel, borrador, rectángulo y bucket
- [x] Duplicar/eliminar set y reordenar/borrar reglas desde la UI; al elegir un tile del tileset se sale del modo pintura Rule Tile
- [x] Acciones deshacibles/rehacibles (incluye cambios de vecinos en el mismo paso)
- [x] Export/import de `ruleTiles` y de `layers[].ruleMap` solo cuando hay valores; consumidores que leen `data` siguen compatibles
- [x] Autoguardado/restauración de sets, reglas y ownership; secuencias `rt_N` / `rr_N` se recuperan al importar
- [x] Verificado con Chrome headless: 2 sets, reglas `E=this` y `N=this`, repintado multi-set, borrado, undo/redo, pintura normal, rectángulo, export/import, autosave+restore, UI (ciclo de patrón, toggle y botón nuevo) — 28/28 checks

## Importar / exportar Rule Tiles (aislado)
- [x] Formato standalone `{ format: "creador-ruletiles", version: 1, tileset, ruleTiles }`: solo definiciones de reglas, sin `layers`/`ruleMap` ni PNG embebido
- [x] `paintId` se fuerza a `null` al exportar e importar: importar no activa la pintura; se selecciona el primer set importado
- [x] Botón **Exportar** (`btn-ruletile-export`) descarga `rule-tiles.json`; si no hay sets, avisa por status y no descarga
- [x] Input **Importar** (`input-ruletiles`) acepta el standalone y también un JSON de mapa completo (extrae `data.ruleTiles`)
- [x] Modal de 3 opciones (siempre se pregunta): **Fusionar (IDs nuevos)** conserva sets/ownership existentes; **Reemplazar todo** conserva IDs importados, borra sets actuales y limpia `ruleMap` con `fill('')`; **Cancelar** no modifica nada
- [x] Si el tileset difiere (nombre/columnas/filas o sin textura destino), muestra aviso e importa tal cual: sin remapeo ni PNG embebido
- [x] Recuperación de secuencias `rt_N` / `rr_N` tras reemplazar con IDs altos, para evitar colisiones al crear sets/reglas después
- [x] La importación no entra en Ctrl+Z (consistente con crear/borrar sets)
- [x] Compatibilidad mantenida: `layers[].data` sigue con tiles resueltos y `ruleTiles`/`ruleMap` son metadatos opcionales
- [x] Documentado en `README.md` (no se tocó `GUIA_PIXIJS.md`)
- [x] Verificado con Chrome headless: export standalone + blob, extracción desde standalone y desde mapa completo, rechazo de JSON sin ruleTiles o con sets inválidos, avisos de tileset, merge/replace/cancel desde el modal, input limpiado, JSON inválido con alert/status, botón exportar — 50/50 checks, sin errores de navegador

## Publicación
- [x] Inicializar repositorio Git y crear commit inicial
- [x] Configurar remote `origin` → `https://github.com/franquinator/LevelCreator.git`
- [x] Publicar rama `main` en GitHub

## Cambios recientes
- [x] Convertir todos los `src/*.js` de módulos ES a scripts globales (`window.*`) para evitar CORS con `file://`.
- [x] `index.html`: cargar PixiJS v8 UMD (`pixi.min.js`) + scripts en orden de dependencias (sin `type="module"`).
- [x] Fix `SyntaxError: Identifier 'PIXI' has already been declared`: usar alias `pixi = window.PIXI` (UMD ya define `PIXI` global) y llamar `window.createRenderer(...)` desde `main.js`.
- [x] Debug con Chrome headless: verificado flujo completo (seleccionar tile → crear habitación → suelo interior → aplicar cambios en habitación existente). Fix: preview de suelo, veto de tiles transparentes como suelo y clamp de valores -1/NaN.
- [x] Documentación actualizada para objetos libres: `README.md` (incluye corrección de ejecución por doble clic / `file://`) y `GUIA_PIXIJS.md` (sección `objects`).
- [x] `src/tools/object.js` separa hit-test, colocación y arrastre de instancias; `ui.js` muestra propiedades editables de definición/instancia.
- [x] Implementada vista previa de colisión con overlay y caja única por definición de objeto (`editor.js`, `renderer.js`, `ui.js`, `io.js`).
- [x] Implementados Rule Tiles tipo Unity (`src/ruletiles.js`, `editor.js`, `ui.js`, `io.js`, `tools/brush.js`) con multi-set mediante `layer.ruleMap`; documentado en `README.md` (no se tocó `GUIA_PIXIJS.md`).
- [x] Importación/exportación aislada de Rule Tiles (`index.html`, `src/io.js`, `src/ui.js`, `styles.css`): formato standalone, modal fusionar/reemplazar/cancelar, aviso de tileset y `paintId` nulo.

## Notas / pendientes siguientes
- [ ] Mejorar auto-tiling en tiempo real al pintar/borrar paredes manualmente (recalcular vecinos con bitmask).
- [ ] Soporte de "stamp" multi-tile / selección rectangular en tileset.
- [ ] Mover/redimensionar habitación con drag directo en el canvas (hoy se edita por formulario).
- [ ] Exportar/importar preset de autotile como archivo separado.
- [ ] Opción de empaquetar proyecto (mapa + referencia de tileset).
- [ ] Ajustar mapeo específico según el tileset real del usuario (cuando lo cargue).
