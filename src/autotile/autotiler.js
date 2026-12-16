

/**
 * Autotiler: resolves which tile to place based on neighbors and scheme.
 *
 * Two modes of use:
 * 1. Room placement: the room tool knows exact roles (top/left/front_upper etc.) and uses placeRoom()
 * 2. Generic autotile: compute bitmask from neighbors on a wall layer and resolve via scheme mapping
 */

// 4-bit neighbor bitmask: N=1, E=2, S=4, W=8
const N = 1, E = 2, S = 4, W = 8;
// 8-bit: N=1, NE=2, E=4, SE=8, S=16, SW=32, W=64, NW=128
const B_N=1, B_NE=2, B_E=4, B_SE=8, B_S=16, B_SW=32, B_W=64, B_NW=128;

function getRoleTile(editor, roleKey) {
  const v = editor.autotile.roles[roleKey];
  return (typeof v === 'number' && v >= 0) ? v : -1;
}

function setRoleTile(editor, roleKey, tileId) {
  editor.autotile.roles[roleKey] = tileId;
}

function computeBitmask4(editor, layerName, x, y) {
  // Consider a neighbor "filled" if it has a non-empty tile on the given layer OR is part of a wall placement
  const has = (nx, ny) => editor.inBounds(nx, ny) && editor.getTile(layerName, nx, ny) !== -1;
  let mask = 0;
  if (has(x, y - 1)) mask |= N;
  if (has(x + 1, y)) mask |= E;
  if (has(x, y + 1)) mask |= S;
  if (has(x - 1, y)) mask |= W;
  return mask;
}

function computeBitmask8(editor, layerName, x, y) {
  const has = (nx, ny) => editor.inBounds(nx, ny) && editor.getTile(layerName, nx, ny) !== -1;
  let mask = 0;
  if (has(x, y - 1)) mask |= B_N;
  if (has(x + 1, y - 1)) mask |= B_NE;
  if (has(x + 1, y)) mask |= B_E;
  if (has(x + 1, y + 1)) mask |= B_SE;
  if (has(x, y + 1)) mask |= B_S;
  if (has(x - 1, y + 1)) mask |= B_SW;
  if (has(x - 1, y)) mask |= B_W;
  if (has(x - 1, y - 1)) mask |= B_NW;
  return mask;
}

// Simplified blob47 resolver: reduce 8-bit mask to a role using common rules.
// Diagonals only count if the two adjacent cardinals are present.
function resolveBlobRole(mask) {
  const n  = !!(mask & B_N);
  const ne = !!(mask & B_NE);
  const e  = !!(mask & B_E);
  const se = !!(mask & B_SE);
  const s  = !!(mask & B_S);
  const sw = !!(mask & B_SW);
  const w  = !!(mask & B_W);
  const nw = !!(mask & B_NW);

  const cn = n;
  const ce = e;
  const cs = s;
  const cw = w;
  const cne = n && e && ne;
  const cse = s && e && se;
  const csw = s && w && sw;
  const cnw = n && w && nw;

  // Build a 4-bit-like key plus corner info for role selection
  const card = (cn?1:0) | (ce?2:0) | (cs?4:0) | (cw?8:0);

  // Full center with all diagonals
  if (card === 15) {
    if (cne && cse && csw && cnw) return 'center';
    if (!cnw && cne && cse && csw) return 'inner_tl';
    if (!cne && cnw && cse && csw) return 'inner_tr';
    if (!cse && cnw && cne && csw) return 'inner_br';
    if (!csw && cnw && cne && cse) return 'inner_bl';
    // mixed inner corners - fall back to center
    return 'center';
  }

  switch (card) {
    case 0: return 'isolated';
    case 1: return 'cap_s';      // connected north only -> vertical cap ending south
    case 2: return 'cap_w';
    case 4: return 'cap_n';
    case 8: return 'cap_e';
    case 5: return 'vertical';
    case 10: return 'horizontal';
    case 6: return cne ? 'corner_tl' : 'corner_tl'; // N? no, S+E
    case 3: return cne ? 'corner_bl' : 'corner_bl'; // N+E
    case 12: return csw ? 'corner_tr' : 'corner_tr'; // S+W
    case 9: return cnw ? 'corner_br' : 'corner_br'; // N+W
    case 7: return 't_left';   // N+E+S
    case 14: return 't_top';   // E+S+W
    case 13: return 't_right'; // N+S+W
    case 11: return 't_bottom';// N+E+W
    default: return 'center';
  }
}

// Resolve a tile for a wall cell using the current scheme.
// layerName is the layer being evaluated (usually 'walls').
function resolveAutoTile(editor, layerName, x, y) {
  const scheme = getScheme(editor.autotile.scheme);
  if (scheme.id === 'blob47' || scheme.id === 'custom') {
    const mask = computeBitmask8(editor, layerName, x, y);
    const role = resolveBlobRole(mask);
    return getRoleTile(editor, role);
  }
  // 4-bit schemes
  const mask = computeBitmask4(editor, layerName, x, y);
  const role = (scheme.maskToRole && scheme.maskToRole[mask]) || 'isolated';
  // try scheme role, fall back to generic
  const tile = getRoleTile(editor, role);
  return tile;
}

/**
 * Place a room rectangle: fills floor and places 3/4 top-down walls.
 * Returns an array of cell changes {layer, x, y, value} to be applied via editor.paintCells.
 *
 * Layout (3/4 top-down) — CORREGIDO:
 *   y = ry-1         -> pared TRASERA (arriba), parte SUPERIOR de los 2 tiles (wall_top)
 *   y = ry           -> pared TRASERA, parte INFERIOR de los 2 tiles (walls) + primera fila de suelo
 *   y = ry+1 .. bottom-1 -> paredes laterales (1 tile) y suelo
 *   y = bottom       -> borde FRONTAL (abajo), 1 tile (wall_front)
 *
 * La pared que mira a cámara es la de ARRIBA (2 tiles de alto, sobre el personaje).
 * El borde inferior es bajo (1 tile) para no tapar el interior.
 * El rectángulo de la habitación = área de SUELO; la pared trasera se extiende 1 tile por encima.
 */
function buildRoomPlacement(editor, room) {
  const { x: rx, y: ry, w: rw, h: rh } = room;
  // Floor tile priority:
  // 1) Room's explicit floorTile (from UI / room properties)
  // 2) 'floor' role mapped in autotile panel
  // 3) Currently selected tile
  let floorTile = -1;
  if (typeof room.floorTile === 'number' && room.floorTile >= 0) floorTile = room.floorTile;
  else floorTile = getRoleTile(editor, 'floor');
  if (floorTile < 0 && editor.selectedTile >= 0) floorTile = editor.selectedTile;
  if (floorTile < 0) floorTile = 0;
  const cells = [];

  const put = (layer, x, y, roleKey) => {
    if (!editor.inBounds(x, y)) return;
    const tile = roleKey === '__floor__' ? floorTile : getRoleTile(editor, roleKey);
    // Only place if we have a mapping (>=0). For floor, allow -1? no, floor should be explicit.
    if (tile === -1 && roleKey !== '__floor__') return;
    cells.push({ layer, x, y, value: tile });
  };

  const bottom = ry + rh - 1;
  const right = rx + rw - 1;

  // 1) Floor fill SOLO en el interior (excluye los 4 bordes: los ocupan las paredes)
  for (let y = ry + 1; y <= bottom - 1; y++) {
    for (let x = rx + 1; x <= right - 1; x++) {
      if (floorTile >= 0) cells.push({ layer: 'floor', x, y, value: floorTile });
    }
  }

  // 2) Pared TRASERA (arriba) — 2 tiles de alto.
  //    Fila superior en wall_top (se dibuja sobre el personaje), fila inferior en walls.
  //    Parte superior: ry-1. Parte inferior: ry.
  const upperY = ry - 1;
  const lowerY = ry;
  for (let x = rx; x <= right; x++) {
    let upRole = 'back_upper';
    let lowRole = 'back_lower';
    if (x === rx) { upRole = 'back_corner_tl_u'; lowRole = 'back_corner_tl_l'; }
    else if (x === right) { upRole = 'back_corner_tr_u'; lowRole = 'back_corner_tr_l'; }

    if (editor.inBounds(x, upperY)) put('wall_top', x, upperY, upRole);
    put('walls', x, lowerY, lowRole);
  }

  // 3) Paredes laterales (1 tile), filas intermedias
  for (let y = ry + 1; y <= bottom - 1; y++) {
    put('walls', rx, y, 'left_wall');
    put('walls', right, y, 'right_wall');
  }

  // 4) Borde FRONTAL (abajo) — 1 tile de alto en wall_front
  for (let x = rx; x <= right; x++) {
    let role = 'front_wall';
    if (x === rx) role = 'front_corner_l';
    else if (x === right) role = 'front_corner_r';
    put('wall_front', x, bottom, role);
  }

  return cells;
}

/**
 * Erase room placement (best-effort): clears floor and wall cells in the room area.
 */
function buildRoomClear(editor, room) {
  const { x: rx, y: ry, w: rw, h: rh } = room;
  const cells = [];
  const bottom = ry + rh - 1;
  const right = rx + rw - 1;
  const clear = (layer, x, y) => { if (editor.inBounds(x,y)) cells.push({ layer, x, y, value: -1 }); };

  for (let y = ry; y < ry + rh; y++) {
    for (let x = rx; x < rx + rw; x++) {
      clear('floor', x, y);
      clear('walls', x, y);
      clear('wall_front', x, y);
      clear('wall_top', x, y);
    }
  }
  // pared trasera (fila superior, por encima del rectángulo)
  for (let x = rx; x <= right; x++) {
    clear('wall_top', x, ry - 1);
    clear('walls', x, ry - 1);
  }
  return cells;
}

function getRoomRoles() {
  return ROOM_ROLES;
}

Object.assign(window, { getRoleTile, setRoleTile, computeBitmask4, computeBitmask8, resolveBlobRole, resolveAutoTile, buildRoomPlacement, buildRoomClear, getRoomRoles });