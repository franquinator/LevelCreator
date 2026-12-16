// Autotile scheme definitions.
// Each scheme defines how neighbors produce a bitmask and which roles exist.
// Roles are mapped by the user to tile IDs from the tileset.

const SCHEMES = {
  bit4: {
    id: 'bit4',
    name: '4-bit (16)',
    // bits: N=1, E=2, S=4, W=8
    bits: { N: 1, E: 2, S: 4, W: 8 },
    useDiagonals: false,
    // mask -> role key
    maskToRole: {
      0:  'isolated',
      1:  'cap_s',      // only N neighbor
      2:  'cap_w',      // only E
      3:  'corner_bl',  // N+E
      4:  'cap_n',
      5:  'vertical',
      6:  'corner_tl',
      7:  't_left',     // N+E+S
      8:  'cap_e',
      9:  'corner_br',
      10: 'horizontal',
      11: 't_bottom',
      12: 'corner_tr',
      13: 't_right',
      14: 't_top',
      15: 'center',
    },
    roles: [
      'isolated','vertical','horizontal','center',
      'cap_n','cap_s','cap_e','cap_w',
      'corner_tl','corner_tr','corner_bl','corner_br',
      't_top','t_bottom','t_left','t_right',
    ],
  },

  rpg16: {
    id: 'rpg16',
    name: 'RPGMaker (16)',
    bits: { N: 1, E: 2, S: 4, W: 8 },
    useDiagonals: false,
    maskToRole: {
      0:'isolated',1:'vertical_n',2:'horizontal_e',3:'corner_bl',4:'vertical_s',5:'vertical',6:'corner_tl',7:'edge_left',
      8:'horizontal_w',9:'corner_br',10:'horizontal',11:'edge_bottom',12:'corner_tr',13:'edge_right',14:'edge_top',15:'center'
    },
    roles: [
      'isolated','center','horizontal','vertical',
      'corner_tl','corner_tr','corner_bl','corner_br',
      'edge_top','edge_bottom','edge_left','edge_right',
      'vertical_n','vertical_s','horizontal_e','horizontal_w'
    ],
  },

  blob47: {
    id: 'blob47',
    name: '8-bit Blob (47)',
    // bits: N=1, NE=2, E=4, SE=8, S=16, SW=32, W=64, NW=128
    bits: { N:1, NE:2, E:4, SE:8, S:16, SW:32, W:64, NW:128 },
    useDiagonals: true,
    // We map to a simplified role family; the full 47-tile lookup is handled by index in autotiler.
    // Here we expose common roles for manual mapping; advanced users can map by mask key in custom mode.
    roles: [
      'isolated','center',
      'edge_top','edge_bottom','edge_left','edge_right',
      'corner_tl','corner_tr','corner_bl','corner_br',
      'inner_tl','inner_tr','inner_bl','inner_br',
      't_top','t_bottom','t_left','t_right',
      'vertical','horizontal',
      'cap_n','cap_s','cap_e','cap_w',
      // diagonal-only / extended blob roles
      'd_tl','d_tr','d_bl','d_br',
      'edge_top_l','edge_top_r','edge_bottom_l','edge_bottom_r',
      'edge_left_t','edge_left_b','edge_right_t','edge_right_b',
      'single_n','single_e','single_s','single_w'
    ],
    maskToRole: null, // computed via blob lookup
  },

  custom: {
    id: 'custom',
    name: 'Custom',
    bits: { N:1, NE:2, E:4, SE:8, S:16, SW:32, W:64, NW:128 },
    useDiagonals: true,
    roles: [
      'isolated','center','edge_top','edge_bottom','edge_left','edge_right',
      'corner_tl','corner_tr','corner_bl','corner_br',
      'inner_tl','inner_tr','inner_bl','inner_br',
      't_top','t_bottom','t_left','t_right','vertical','horizontal',
      'cap_n','cap_s','cap_e','cap_w'
    ],
    maskToRole: null,
  }
};

// Roles specific to 3/4 top-down room construction (used by room tool).
// Front wall is 2 tiles high: front_upper sits on the room edge row, front_lower sits one row below it.
const ROOM_ROLES = [
  { key: 'floor',          label: 'Suelo',                    layer: 'floor',      stack: 1 },
  { key: 'back_upper',     label: 'Pared trasera ARRIBA (2t)',layer: 'wall_top',   stack: 2 },
  { key: 'back_lower',     label: 'Pared trasera ABAJO (2t)', layer: 'walls',      stack: 2 },
  { key: 'front_wall',     label: 'Borde frontal (1t)',       layer: 'wall_front', stack: 1 },
  { key: 'left_wall',      label: 'Pared izquierda (1t)',     layer: 'walls',      stack: 1 },
  { key: 'right_wall',     label: 'Pared derecha (1t)',       layer: 'walls',      stack: 1 },
  { key: 'back_corner_tl_u', label: 'Esquina tr lesq (arriba)',layer:'wall_top',   stack: 2 },
  { key: 'back_corner_tl_l', label: 'Esquina tr lesq (abajo)', layer:'walls',      stack: 2 },
  { key: 'back_corner_tr_u', label: 'Esquina tr der (arriba)', layer:'wall_top',   stack: 2 },
  { key: 'back_corner_tr_l', label: 'Esquina tr der (abajo)',  layer:'walls',      stack: 2 },
  { key: 'front_corner_l', label: 'Esquina frontal izq (1t)', layer: 'wall_front', stack: 1 },
  { key: 'front_corner_r', label: 'Esquina frontal der (1t)', layer: 'wall_front', stack: 1 },
  { key: 'wall_top_cap',   label: 'Tope superior (wall_top)',  layer: 'wall_top',   stack: 1 },
  { key: 'inner_tl',       label: 'Interior sup-izq',          layer: 'walls',      stack: 1 },
  { key: 'inner_tr',       label: 'Interior sup-der',          layer: 'walls',      stack: 1 },
  { key: 'inner_bl',       label: 'Interior inf-izq',          layer: 'wall_front', stack: 1 },
  { key: 'inner_br',       label: 'Interior inf-der',          layer: 'wall_front', stack: 1 },
];

function createDefaultAutotileConfig() {
  const roles = {};
  for (const r of ROOM_ROLES) roles[r.key] = -1;
  // also include generic scheme roles
  for (const s of Object.values(SCHEMES)) {
    for (const key of s.roles) {
      if (!(key in roles)) roles[key] = -1;
    }
  }
  return {
    scheme: 'bit4',
    roles,
  };
}

function getScheme(id) {
  return SCHEMES[id] || SCHEMES.bit4;
}

// Preset para "Room_Builder_free_32x32.png" (17 columnas x 23 filas).
// Pared trasera (arriba) = 2 tiles de alto: back_upper (fila 5) + back_lower (fila 6).
// Borde frontal (abajo) = 1 tile. Suelo de cuadros = 130.
// Es un punto de partida: cada rol se puede remapear con el picker del panel.
const ROOM_BUILDER_PRESET = {
  floor: 130,
  back_upper: 85,   // fila 5: borde blanco de techo + cara (mitad superior)
  back_lower: 102,  // fila 6: cara + zócalo (mitad inferior)
  front_wall: 89,   // cara simple de 1 tile (borde frontal bajo)
  left_wall: 86,
  right_wall: 93,
  back_corner_tl_u: 85,
  back_corner_tl_l: 102,
  back_corner_tr_u: 94,
  back_corner_tr_l: 111,
  front_corner_l: 86,
  front_corner_r: 93,
  wall_top_cap: 85,
  inner_tl: 88,
  inner_tr: 88,
  inner_bl: 105,
  inner_br: 105,
};

function applyRoomBuilderPreset(editor) {
  for (const key of Object.keys(editor.autotile.roles)) editor.autotile.roles[key] = -1;
  for (const [key, val] of Object.entries(ROOM_BUILDER_PRESET)) editor.autotile.roles[key] = val;
  editor.autotile.scheme = 'bit4';
  editor.autotile.preset = 'room_builder';
  const presetSel = document.getElementById('autotile-preset-select');
  if (presetSel) presetSel.value = 'room_builder';
  editor.roomFloorTile = ROOM_BUILDER_PRESET.floor;
  const floorInput = document.getElementById('room-floor-tile');
  if (floorInput) floorInput.value = String(ROOM_BUILDER_PRESET.floor);
  editor.markDirty();
  if (editor.ui) editor.ui.refreshAll();
  editor.setStatus('Preset "Room Builder" aplicado (pared roja + suelo cuadros).');
}

Object.assign(window, { SCHEMES, ROOM_ROLES, ROOM_BUILDER_PRESET, createDefaultAutotileConfig, getScheme, applyRoomBuilderPreset });