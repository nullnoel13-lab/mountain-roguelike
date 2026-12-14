// world.js — seeded generation of the nine-region pass, its one quest, its
// true clue, the gear that gates its dangers, and the changed return pass.
// Pure data + geometry: no DOM, so tests can build a thousand passes.

import { MAP, REGION_POS, REGION_NAMES, QUESTS, PLAYER, MONSTERS } from './config.js';
import { makeRng } from './random.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < MAP.width && y < MAP.height;
export const tileAt = (s, x, y) => (inBounds(x, y) ? s.tiles[y][x] : '#');
export function setTile(s, x, y, ch) { if (inBounds(x, y)) s.tiles[y][x] = ch; }

export function regionAt(x, y) {
  const col = Math.min(2, Math.floor(x / MAP.regionW));
  const row = Math.min(2, Math.floor(y / MAP.regionH));
  for (let n = 1; n <= 9; n++) if (REGION_POS[n].col === col && REGION_POS[n].row === row) return n;
  return 1;
}
export const regionRect = (n) => ({
  x0: REGION_POS[n].col * MAP.regionW, y0: REGION_POS[n].row * MAP.regionH,
  x1: REGION_POS[n].col * MAP.regionW + MAP.regionW - 1,
  y1: REGION_POS[n].row * MAP.regionH + MAP.regionH - 1,
});

const HARD = new Set(['#', '%', 'O']); // rock, avalanche rubble, crevasse
export const isHard = (ch) => HARD.has(ch);

/** Can the adventurer stand here? Chasm 'v' needs the rope; that is the gate. */
export function passable(s, x, y) {
  if (!inBounds(x, y)) return false;
  const ch = tileAt(s, x, y);
  if (HARD.has(ch)) return false;
  if (ch === 'v') return !!s.player.gear.rope;
  if (ch === '&' || ch === 'C') return false; // quest object: bump to use
  return true;
}
export const monsterPassable = (s, x, y) => {
  const ch = tileAt(s, x, y);
  return inBounds(x, y) && !HARD.has(ch) && ch !== 'v' && ch !== '&' && ch !== 'C';
};

/** Bresenham line; `blockers` is a Set of glyphs that stop the line. */
export function lineClear(s, x0, y0, x1, y1, blockers) {
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (let guard = 0; guard < 200; guard++) {
    if (x === x1 && y === y1) return true;
    if (!(x === x0 && y === y0) && blockers.has(tileAt(s, x, y))) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return false;
}
export const sightClear = (s, x0, y0, x1, y1) => lineClear(s, x0, y0, x1, y1, new Set(['#', '%']));
export const shotClear = (s, x0, y0, x1, y1) => lineClear(s, x0, y0, x1, y1, new Set(['#', '%', 'T']));

export function sightRadius(s) {
  const region = regionAt(s.player.x, s.player.y);
  if (region === 7 && !s.player.gear.lantern) return PLAYER.darkSight;
  if (s.phase === 'return' && !s.player.gear.lantern) return 4; // night fell
  return region === 7 ? PLAYER.lanternSight : PLAYER.sight;
}
export function isVisible(s, x, y) {
  const r = sightRadius(s);
  const dx = x - s.player.x, dy = y - s.player.y;
  if (dx * dx + dy * dy > r * r + r) return false;
  return sightClear(s, s.player.x, s.player.y, x, y);
}

/** Breadth-first path (4-dir). Returns steps excluding start, or null. */
export function findPath(s, sx, sy, tx, ty, canStand = (x, y) => passable(s, x, y)) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (prev.has(k) || !inBounds(nx, ny)) continue;
      if (!(nx === tx && ny === ty) && !canStand(nx, ny)) continue;
      if (nx === tx && ny === ty && !canStand(nx, ny) && tileAt(s, nx, ny) !== '<') {
        // target may be a door/object tile the caller wants to reach beside
      }
      prev.set(k, [x, y]);
      if (nx === tx && ny === ty) {
        const path = [];
        let cur = [nx, ny];
        while (cur && !(cur[0] === sx && cur[1] === sy)) { path.unshift({ x: cur[0], y: cur[1] }); cur = prev.get(key(cur[0], cur[1])); }
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

const BIOMES = {
  1: { floor: '.', scatter: [[',', 16], ['T', 5]] },
  2: { floor: ',', scatter: [['T', 22], ['.', 8]] },
  3: { floor: ':', scatter: [['^', 6], ['.', 10], ['o', 0]] },
  4: { floor: '=', scatter: [['O', 7], ['.', 6], ['^', 3]] },
  5: { floor: '.', scatter: [['^', 5], [',', 8], ['T', 4]] },
  6: { floor: '.', scatter: [['^', 4], [':', 8]] },
  7: { floor: '.', scatter: [['^', 3], [':', 6]] },
  8: { floor: '.', scatter: [['^', 16], [':', 12]] },
  9: { floor: '.', scatter: [['^', 14], [':', 6]] },
};

// Which ordinary monsters haunt each region on the ascent.
const HAUNTS = {
  1: [], 2: ['w'], 3: ['g', 's'], 4: ['g', 'w'], 5: ['s'],
  6: ['s', 'g'], 7: ['W', 'W'], 8: ['w', 'b', 's'], 9: ['w', 's'],
};

export function createGame(seed) {
  const rng = makeRng(seed);
  const questType = ['relic', 'curse', 'beast'][Math.abs(Number(seed) || 0) % 3] ||
    rng.pick(['relic', 'curse', 'beast']);
  const tiles = Array.from({ length: MAP.height }, () => Array(MAP.width).fill('.'));

  for (let n = 1; n <= 9; n++) {
    const r = regionRect(n), biome = BIOMES[n];
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) tiles[y][x] = biome.floor;
    for (const [ch, count] of biome.scatter) {
      for (let i = 0; i < count; i++) {
        const x = rng.int(r.x0 + 1, r.x1 - 1), y = rng.int(r.y0 + 1, r.y1 - 1);
        tiles[y][x] = ch;
      }
    }
  }
  // The chasm cuts region 6 in two; only the rope crosses it.
  const r6 = regionRect(6);
  const chasmX = r6.x0 + 7;
  for (let y = r6.y0; y <= r6.y1; y++) { tiles[y][chasmX] = 'v'; tiles[y][chasmX + 1] = 'v'; }
  const bridgeY = r6.y0 + 4;
  tiles[bridgeY][chasmX - 1] = '='; // a broken plank, stopping at the drop

  // Rock between regions, then a door between consecutive regions.
  for (let y = 0; y < MAP.height; y++) { tiles[y][15] = '#'; tiles[y][30] = '#'; }
  for (let x = 0; x < MAP.width; x++) { tiles[9][x] = '#'; tiles[18][x] = '#'; }
  for (let x = 0; x < MAP.width; x++) { tiles[0][x] = '#'; tiles[MAP.height - 1][x] = '#'; }
  for (let y = 0; y < MAP.height; y++) { tiles[y][0] = '#'; tiles[y][MAP.width - 1] = '#'; }

  const doors = {};
  for (let n = 1; n < 9; n++) {
    const a = REGION_POS[n], b = REGION_POS[n + 1];
    let dx, dy;
    if (b.col === a.col + 1) { dx = b.col * MAP.regionW; dy = a.row * MAP.regionH + rng.int(2, 6); }
    else if (b.col === a.col - 1) { dx = a.col * MAP.regionW; dy = a.row * MAP.regionH + rng.int(2, 6); }
    else if (b.row === a.row - 1) { dy = a.row * MAP.regionH; dx = a.col * MAP.regionW + rng.int(3, 11); }
    else { dy = b.row * MAP.regionH; dx = a.col * MAP.regionW + rng.int(3, 11); }
    tiles[dy][dx] = '.';
    doors[n + '-' + (n + 1)] = { x: dx, y: dy };
    // Keep both mouths of the door clear of scatter.
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = dx + ox, y = dy + oy;
      if (x > 0 && y > 0 && x < MAP.width - 1 && y < MAP.height - 1 && tiles[y][x] !== 'v') tiles[y][x] = '.';
    }
  }
  // Return cracks: sealed rock now, opened by the change (8->5 and 5->2).
  const cracks = [
    { x: 15 + rng.int(4, 10), y: 9, from: 8, to: 5 },
    { x: 15 + rng.int(4, 10), y: 18, from: 5, to: 2 },
  ];

  const state = {
    seed, questType, quest: QUESTS[questType], tiles, doors, cracks, chasmX, bridgeY,
    phase: 'ascent', turn: 0, kills: 0, gold: 0, outcome: null, banner: null,
    player: {
      x: 3, y: 22, hp: PLAYER.hp, maxHp: PLAYER.hp, braced: false,
      gear: { lantern: false, salt: false, rope: false, crampons: false },
      oil: 0, saltPouches: 0, stones: 2,
    },
    monsters: [], items: [], log: [], visited: new Set([1]), shrineUsed: false,
    exit: { x: 2, y: 22 }, questPos: null, clue: '', rngState: rng,
  };
  tiles[22][2] = '<'; tiles[22][3] = '.'; tiles[21][3] = '!'; // exit, start, clue sign
  const r5 = regionRect(5);
  tiles[r5.y0 + 4][r5.x0 + 7] = '+'; // the shrine heals once and refills oil/salt

  const freeTile = (region, minDistFromPlayer = 0) => {
    const r = regionRect(region);
    for (let tries = 0; tries < 300; tries++) {
      const x = rng.int(r.x0 + 1, r.x1 - 1), y = rng.int(r.y0 + 1, r.y1 - 1);
      const ch = tiles[y][x];
      if (['#', '%', 'O', 'v', '<', '!', '+', '&', 'C'].includes(ch)) continue;
      if (Math.abs(x - state.player.x) + Math.abs(y - state.player.y) < minDistFromPlayer) continue;
      if (state.items.some((i) => i.x === x && i.y === y)) continue;
      if (state.monsters.some((m) => m.x === x && m.y === y)) continue;
      return { x, y };
    }
    return { x: r.x0 + 2, y: r.y0 + 2 };
  };

  // Gear is always found before the danger it gates.
  const gearSpots = [
    ['lantern', 2, '(', 'Lantern'], ['crampons', 3, ']', 'Crampons'],
    ['rope', 5, 'R', 'Rope'], ['salt', 5, 'S', 'Salt pouch'],
  ];
  for (const [kind, region, glyph, name] of gearSpots) {
    const p = freeTile(region);
    state.items.push({ ...p, kind, glyph, name, region });
  }
  for (const [kind, region, glyph, name] of [
    ['herb', 5, 'h', 'healing herb'], ['herb', 7, 'h', 'healing herb'],
    ['potion', 8, '!', 'potion'], ['stone', 3, 'o', 'throwing stone'],
    ['stone', 3, 'o', 'throwing stone'], ['gold', 2, '$', 'old coins'],
    ['gold', 6, '$', 'old coins'], ['gold', 8, '$', 'old coins'],
  ]) {
    const p = freeTile(region);
    state.items.push({ ...p, kind, glyph, name, region });
  }

  // The quest object waits on the peak (region 9), guarded.
  const r9 = regionRect(9);
  const qx = r9.x0 + 10, qy = r9.y0 + 4;
  state.questPos = { x: qx, y: qy };
  if (questType !== 'beast') tiles[qy][qx] = QUESTS[questType].object;
  for (let y = qy - 1; y <= qy + 1; y++) for (let x = qx - 1; x <= qx + 1; x++) {
    if (tiles[y][x] !== QUESTS[questType].object) tiles[y][x] = '^';
  }

  let id = 1;
  const spawn = (kind, region) => {
    const p = freeTile(region, 6);
    const def = MONSTERS[kind];
    state.monsters.push({
      id: id++, kind, name: def.name, x: p.x, y: p.y, hp: def.hp, maxHp: def.hp,
      dmg: def.dmg, intent: null, blind: 0, staggered: false, alive: true, region,
    });
  };
  for (let n = 2; n <= 9; n++) for (const kind of HAUNTS[n]) spawn(kind, n);
  if (questType === 'beast') {
    const def = MONSTERS.B;
    state.monsters.push({
      id: id++, kind: 'B', name: def.name, x: qx, y: qy, hp: def.hp, maxHp: def.hp,
      dmg: def.dmg, intent: null, blind: 0, staggered: false, alive: true, region: 9,
    });
  }

  const gearRegion = (kind) => state.items.find((i) => i.kind === kind).region;
  state.clue =
    `Carved sign (true): "${QUESTS[questType].objectName} waits in 9 ${REGION_NAMES[9]}. ` +
    `Crampons in ${gearRegion('crampons')} ${REGION_NAMES[gearRegion('crampons')]} tame the Icefall; ` +
    `the rope in ${gearRegion('rope')} ${REGION_NAMES[gearRegion('rope')]} crosses the chasm in 6; ` +
    `a lantern in ${gearRegion('lantern')} ${REGION_NAMES[gearRegion('lantern')]} lights the Dark Gallery. ` +
    `Then the pass changes behind you."`;
  state.log = [
    'The mountain calls. Read the sign: the clue is true.',
    QUESTS[questType].verb,
  ];
  return state;
}

/**
 * The pass changes on the way back: night falls, an avalanche seals the
 * 4-5 door, ice melts to water, cracks open a shorter way down, and fresh
 * hunters take the trail. Called the moment the quest is settled.
 */
export function changePass(s) {
  s.phase = 'return';
  const door = s.doors['4-5'];
  if (door) setTile(s, door.x, door.y, '%');
  for (const c of s.cracks) { setTile(s, c.x, c.y, '.'); setTile(s, c.x, c.y - 1, '.'); setTile(s, c.x, c.y + 1, '.'); }
  // Avalanche rubble spills across the old bridge and the scree.
  for (let y = s.bridgeY - 2; y <= s.bridgeY + 2; y++) if (tileAt(s, s.chasmX - 2, y) !== 'v') setTile(s, s.chasmX - 2, y, '%');
  const r4 = regionRect(4);
  for (let y = r4.y0 + 1; y < r4.y1; y++) for (let x = r4.x0 + 1; x < r4.x1; x++) {
    if (tileAt(s, x, y) === '=' && (x + y) % 2 === 0) setTile(s, x, y, '~');
  }
  const rng = s.rngState;
  let id = Math.max(0, ...s.monsters.map((m) => m.id)) + 1;
  for (const [kind, region] of [['W', 8], ['w', 5], ['W', 5], ['w', 2], ['g', 3]]) {
    const r = regionRect(region);
    for (let tries = 0; tries < 200; tries++) {
      const x = rng.int(r.x0 + 1, r.x1 - 1), y = rng.int(r.y0 + 1, r.y1 - 1);
      if (!monsterPassable(s, x, y) || s.monsters.some((m) => m.alive && m.x === x && m.y === y)) continue;
      if (Math.abs(x - s.player.x) + Math.abs(y - s.player.y) < 7) continue;
      const def = MONSTERS[kind];
      s.monsters.push({
        id: id++, kind, name: def.name, x, y, hp: def.hp, maxHp: def.hp, dmg: def.dmg,
        intent: null, blind: 0, staggered: false, alive: true, region, returned: true,
      });
      break;
    }
  }
  s.banner = 'THE PASS HAS CHANGED — night, avalanche, cracks!';
  s.log.unshift(s.banner);
}
