// Rule Tiles (Unity-like basic): resolve tile by 3x3 neighbor pattern.
// Pattern states: 'any' | 'this' | 'notThis'
// Pattern order: [NW, N, NE, W, C, E, SW, S, SE]

const RULE_DIRS = [
  { dx: -1, dy: -1, i: 0 }, // NW
  { dx:  0, dy: -1, i: 1 }, // N
  { dx:  1, dy: -1, i: 2 }, // NE
  { dx: -1, dy:  0, i: 3 }, // W
  { dx:  0, dy:  0, i: 4 }, // C
  { dx:  1, dy:  0, i: 5 }, // E
  { dx: -1, dy:  1, i: 6 }, // SW
  { dx:  0, dy:  1, i: 7 }, // S
  { dx:  1, dy:  1, i: 8 }, // SE
];

function createDefaultRuleTiles() {
  return { selectedId: null, paintId: null, tiles: [] };
}

function createEmptyRulePattern() {
  return ['any', 'any', 'any', 'any', 'any', 'any', 'any', 'any', 'any'];
}

function normalizeRulePattern(pattern) {
  const out = createEmptyRulePattern();
  if (Array.isArray(pattern)) {
    for (let i = 0; i < 9; i++) {
      const v = pattern[i];
      out[i] = (v === 'this' || v === 'notThis' || v === 'any') ? v : 'any';
    }
  }
  return out;
}

function normalizeRuleTile(rt) {
  const rules = Array.isArray(rt && rt.rules) ? rt.rules : [];
  return {
    id: String((rt && rt.id) || ''),
    name: String((rt && rt.name) || 'Rule Tile'),
    defaultTileId: Number.isInteger(rt && rt.defaultTileId) ? rt.defaultTileId : -1,
    rules: rules.map((r, idx) => ({
      id: String((r && r.id) || `rr_${idx + 1}`),
      outputTileId: Number.isInteger(r && r.outputTileId) ? r.outputTileId : -1,
      pattern: normalizeRulePattern(r && r.pattern),
    })),
  };
}

function getRuleTileById(editor, id) {
  if (!editor.ruleTiles || !Array.isArray(editor.ruleTiles.tiles)) return null;
  return editor.ruleTiles.tiles.find(t => t.id === id) || null;
}

function getActivePaintRuleTile(editor) {
  if (!editor.ruleTiles || !editor.ruleTiles.paintId) return null;
  return getRuleTileById(editor, editor.ruleTiles.paintId);
}

function ruleTileOutputSet(rt) {
  const set = new Set();
  if (!rt) return set;
  if (Number.isInteger(rt.defaultTileId) && rt.defaultTileId >= 0) set.add(rt.defaultTileId);
  for (const r of (rt.rules || [])) {
    if (Number.isInteger(r.outputTileId) && r.outputTileId >= 0) set.add(r.outputTileId);
  }
  return set;
}

function tileBelongsToRuleTile(rt, tileId) {
  if (!rt || !Number.isInteger(tileId) || tileId < 0) return false;
  return ruleTileOutputSet(rt).has(tileId);
}

function getLayerRuleMap(layer, size) {
  if (!layer) return null;
  if (!Array.isArray(layer.ruleMap) || layer.ruleMap.length !== size) return null;
  return layer.ruleMap;
}

function ensureLayerRuleMap(layer, size) {
  if (!layer) return null;
  if (!Array.isArray(layer.ruleMap) || layer.ruleMap.length !== size) {
    const next = new Array(size).fill('');
    if (Array.isArray(layer.ruleMap)) {
      for (let i = 0; i < Math.min(size, layer.ruleMap.length); i++) {
        next[i] = String(layer.ruleMap[i] || '');
      }
    }
    layer.ruleMap = next;
  }
  return layer.ruleMap;
}

function resizeRuleMap(oldMap, oldW, oldH, newW, newH) {
  const next = new Array(newW * newH).fill('');
  const minW = Math.min(oldW, newW);
  const minH = Math.min(oldH, newH);
  const src = Array.isArray(oldMap) ? oldMap : [];
  for (let y = 0; y < minH; y++) {
    for (let x = 0; x < minW; x++) {
      next[y * newW + x] = String(src[y * oldW + x] || '');
    }
  }
  return next;
}

function getRuleOwnerAt(editor, layerName, x, y) {
  const layer = editor.getLayerByName(layerName);
  if (!layer || !editor.inBounds(x, y)) return '';
  const i = editor.idx(x, y);
  const rm = getLayerRuleMap(layer, editor.mapWidth * editor.mapHeight);
  return rm ? String(rm[i] || '') : '';
}

function cellMatchesRuleState(editor, rt, layerName, x, y, state) {
  if (state === 'any') return true;
  const inside = editor.inBounds(x, y);
  const tileId = inside ? editor.getTile(layerName, x, y) : -1;
  const owner = inside ? getRuleOwnerAt(editor, layerName, x, y) : '';
  const isThis = owner === rt.id || (owner === '' && tileBelongsToRuleTile(rt, tileId));
  return state === 'this' ? isThis : !isThis;
}

function resolveRuleTileAt(editor, rt, layerName, x, y) {
  if (!rt) return -1;
  const rules = Array.isArray(rt.rules) ? rt.rules : [];
  for (const rule of rules) {
    const pattern = normalizeRulePattern(rule.pattern);
    let ok = true;
    for (const dir of RULE_DIRS) {
      if (dir.i === 4) continue; // center ignored
      const state = pattern[dir.i] || 'any';
      if (!cellMatchesRuleState(editor, rt, layerName, x + dir.dx, y + dir.dy, state)) {
        ok = false;
        break;
      }
    }
    if (ok) return Number.isInteger(rule.outputTileId) ? rule.outputTileId : rt.defaultTileId;
  }
  return Number.isInteger(rt.defaultTileId) ? rt.defaultTileId : -1;
}

function resolveRuleTileAtForState(editor, rt, x, y, data, ruleMap) {
  if (!rt) return -1;
  const width = editor.mapWidth;
  const height = editor.mapHeight;
  const idx = (nx, ny) => ny * width + nx;
  const inBounds = (nx, ny) => nx >= 0 && ny >= 0 && nx < width && ny < height;
  const rules = Array.isArray(rt.rules) ? rt.rules : [];

  const cellMatches = (nx, ny, state) => {
    if (state === 'any') return true;
    const inside = inBounds(nx, ny);
    const tileId = inside ? data[idx(nx, ny)] : -1;
    const owner = inside ? String(ruleMap[idx(nx, ny)] || '') : '';
    const isThis = owner === rt.id || (owner === '' && tileBelongsToRuleTile(rt, tileId));
    return state === 'this' ? isThis : !isThis;
  };

  for (const rule of rules) {
    const pattern = normalizeRulePattern(rule.pattern);
    let ok = true;
    for (const dir of RULE_DIRS) {
      if (dir.i === 4) continue;
      const state = pattern[dir.i] || 'any';
      if (!cellMatches(x + dir.dx, y + dir.dy, state)) { ok = false; break; }
    }
    if (ok) return Number.isInteger(rule.outputTileId) ? rule.outputTileId : rt.defaultTileId;
  }
  return Number.isInteger(rt.defaultTileId) ? rt.defaultTileId : -1;
}

function collectRuleTileUpdatePoints(editor, points, includeNeighbors = true) {
  const out = [];
  const seen = new Set();
  const push = (x, y) => {
    if (!editor.inBounds(x, y)) return;
    const k = y * editor.mapWidth + x;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ x, y });
  };
  for (const p of points) {
    push(p.x, p.y);
    if (!includeNeighbors) continue;
    for (const dir of RULE_DIRS) {
      if (dir.i === 4) continue;
      push(p.x + dir.dx, p.y + dir.dy);
    }
  }
  return out;
}

// Applies a mutation to a virtual layer snapshot, then recomputes every
// rule-owned cell in the affected neighborhood until stable. This is what
// allows several rule tile sets to coexist: painting set B next to set A
// re-evaluates A's cells without stealing their ownership.
function buildRuleTileChanges(editor, layerName, seedPoints, mutate) {
  const layer = editor.getLayerByName(layerName);
  if (!layer || layer.locked) return [];
  const width = editor.mapWidth;
  const height = editor.mapHeight;
  const size = width * height;
  const baseMap = ensureLayerRuleMap(layer, size).slice();
  const baseData = layer.data.slice();
  const data = baseData.slice();
  const ruleMap = baseMap.slice();

  if (typeof mutate === 'function') mutate(data, ruleMap);

  const region = new Set();
  const addIndex = (i) => {
    if (region.has(i)) return false;
    region.add(i);
    return true;
  };
  const enqueue = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const cy = Math.floor(y);
    const cx = Math.floor(x);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height) addIndex(ny * width + nx);
      }
    }
  };
  for (const p of seedPoints) enqueue(p.x, p.y);

  const maxPasses = Math.min(64, size + 1);
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;
    const ordered = Array.from(region).sort((a, b) => a - b);
    for (const i of ordered) {
      const owner = String(ruleMap[i] || '');
      if (!owner) continue;
      const rt = getRuleTileById(editor, owner);
      if (!rt) continue;
      const x = i % width;
      const y = Math.floor(i / width);
      const resolved = resolveRuleTileAtForState(editor, rt, x, y, data, ruleMap);
      if (data[i] !== resolved) {
        data[i] = resolved;
        changed = true;
        enqueue(x, y);
      }
    }
    if (!changed) break;
  }

  const result = [];
  for (const i of Array.from(region).sort((a, b) => a - b)) {
    const beforeTile = baseData[i];
    const afterTile = data[i];
    const beforeOwner = String(baseMap[i] || '');
    const afterOwner = String(ruleMap[i] || '');
    if (beforeTile === afterTile && beforeOwner === afterOwner) continue;
    result.push({
      layer: layerName,
      x: i % width,
      y: Math.floor(i / width),
      value: afterTile,
      ruleOwner: afterOwner,
      prevRuleOwner: beforeOwner,
    });
  }
  return result;
}

function buildRuleTilePaintChanges(editor, layerName, paintPoints, rtId) {
  const rt = getRuleTileById(editor, rtId);
  if (!rt) return [];
  return buildRuleTileChanges(editor, layerName, paintPoints, (data, ruleMap) => {
    const defaultTile = Number.isInteger(rt.defaultTileId) ? rt.defaultTileId : -1;
    for (const p of paintPoints) {
      if (!editor.inBounds(p.x, p.y)) continue;
      const i = editor.idx(p.x, p.y);
      ruleMap[i] = rt.id;
      if (data[i] === -1) data[i] = defaultTile;
    }
  });
}

function buildRuleTileEraseChanges(editor, layerName, erasePoints) {
  return buildRuleTileChanges(editor, layerName, erasePoints, (data, ruleMap) => {
    for (const p of erasePoints) {
      if (!editor.inBounds(p.x, p.y)) continue;
      const i = editor.idx(p.x, p.y);
      data[i] = -1;
      ruleMap[i] = '';
    }
  });
}

// Recompute rule-owned cells near ordinary paint/erase changes (no ownership change).
function recomputeRuleTileChanges(editor, layerName, points) {
  return buildRuleTileChanges(editor, layerName, points, null);
}

Object.assign(window, {
  RULE_DIRS,
  createDefaultRuleTiles,
  createEmptyRulePattern,
  normalizeRulePattern,
  normalizeRuleTile,
  getRuleTileById,
  getActivePaintRuleTile,
  ruleTileOutputSet,
  tileBelongsToRuleTile,
  getLayerRuleMap,
  ensureLayerRuleMap,
  resizeRuleMap,
  getRuleOwnerAt,
  resolveRuleTileAt,
  collectRuleTileUpdatePoints,
  buildRuleTileChanges,
  buildRuleTilePaintChanges,
  buildRuleTileEraseChanges,
  recomputeRuleTileChanges,
});
