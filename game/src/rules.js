// rules.js — the turn engine. Ordinary encounters are the game: every monster
// telegraphs its intent (red tiles) before it acts, so each turn is a real
// choice — strike and eat the hit, step to high ground or cover, brace and
// counter, or spend gear (flash / salt / rope / stone) to change the terms.

import { MONSTERS, REGION_NAMES } from './config.js';
import {
  tileAt, setTile, regionAt, passable, monsterPassable, sightClear, shotClear,
  isVisible, findPath, changePass, key,
} from './world.js';

const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const aligned = (a, b) => a.x === b.x || a.y === b.y || Math.abs(a.x - b.x) === Math.abs(a.y - b.y);
const stepToward = (a, b) => ({ dx: Math.sign(b.x - a.x), dy: Math.sign(b.y - a.y) });
export const monsterAt = (s, x, y) => s.monsters.find((m) => m.alive && m.x === x && m.y === y);
const log = (s, msg) => { s.log.unshift(msg); s.log = s.log.slice(0, 6); };

export function strikeDamage(s, target) {
  let dmg = 3;
  if (tileAt(s, s.player.x, s.player.y) === '^') dmg += 1; // high ground
  const under = tileAt(s, target.x, target.y);
  if (under === ':' || under === '=') dmg += 1; // scree / ice: bad footing
  return dmg;
}

function dangerTiles(s, m) {
  const p = s.player, d = dist(m, p);
  const around = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (dx || dy) around.push({ x: m.x + dx, y: m.y + dy });
  }
  switch (m.kind) {
    case 'w': { // lunge: two tiles in a straight line
      if (d <= 1) return { type: 'BITE', tiles: [{ x: p.x, y: p.y }] };
      if ((m.x === p.x || m.y === p.y) && d <= 3) {
        const { dx, dy } = stepToward(m, p);
        return { type: 'LUNGE', tiles: [1, 2].map((i) => ({ x: m.x + dx * i, y: m.y + dy * i })), dx, dy };
      }
      return { type: 'STALK', tiles: [] };
    }
    case 'g': { // charge: the whole lane, with knockback
      if ((m.x === p.x || m.y === p.y) && d >= 2 && d <= 4) {
        const { dx, dy } = stepToward(m, p);
        const tiles = [];
        for (let i = 1; i <= d + 1; i++) tiles.push({ x: m.x + dx * i, y: m.y + dy * i });
        return { type: 'CHARGE', tiles, dx, dy };
      }
      if (d <= 1) return { type: 'BUTT', tiles: [{ x: p.x, y: p.y }], dx: Math.sign(p.x - m.x), dy: Math.sign(p.y - m.y) };
      return { type: 'PAW THE GROUND', tiles: [] };
    }
    case 's': { // shoot: the line stays dangerous; a tree breaks it
      if (d >= 3 && d <= 7 && aligned(m, p) && shotClear(s, m.x, m.y, p.x, p.y) && tileAt(s, p.x, p.y) !== 'T') {
        const { dx, dy } = stepToward(m, p), tiles = [];
        for (let i = 1; i <= d + 1; i++) tiles.push({ x: m.x + dx * i, y: m.y + dy * i });
        return { type: 'SHOOT', tiles, dx, dy };
      }
      return { type: d < 3 ? 'FALL BACK' : 'AIM', tiles: [] };
    }
    case 'b': case 'B': { // smash/maul: every adjacent tile
      if (d <= 2) return { type: m.kind === 'B' ? 'MAUL' : 'SMASH', tiles: around };
      if (m.kind === 'B' && aligned(m, p) && d <= 4) {
        const { dx, dy } = stepToward(m, p), tiles = [];
        for (let i = 1; i <= d; i++) tiles.push({ x: m.x + dx * i, y: m.y + dy * i });
        return { type: 'ROAR', tiles, dx, dy };
      }
      return { type: 'LUMBER', tiles: [] };
    }
    case 'W': { // drain: the ring around it; lantern light holds it off
      const dark = regionAt(p.x, p.y) === 7 || s.phase === 'return';
      if (d <= 2 && (dark || !p.gear.lantern)) return { type: 'DRAIN', tiles: around };
      return { type: p.gear.lantern && !dark ? 'SHRINK FROM LIGHT' : 'DRIFT', tiles: [] };
    }
    default: return { type: 'WAIT', tiles: [] };
  }
}

/** Telegraph every nearby monster's next move. Called after each turn. */
export function planIntents(s) {
  for (const m of s.monsters) {
    if (!m.alive) { m.intent = null; continue; }
    if (m.blind > 0 || m.staggered) { m.intent = { type: m.blind > 0 ? 'BLINDED' : 'STAGGERED', tiles: [] }; continue; }
    if (dist(m, s.player) > 9 || !sightClear(s, m.x, m.y, s.player.x, s.player.y)) {
      m.intent = { type: 'UNSEEN', tiles: [] }; continue;
    }
    m.intent = dangerTiles(s, m);
  }
}

export function allDanger(s) {
  const set = new Map();
  for (const m of s.monsters) {
    if (!m.alive || !m.intent || !isVisible(s, m.x, m.y)) continue;
    for (const t of m.intent.tiles) set.set(key(t.x, t.y), m);
  }
  return set;
}

function hurtPlayer(s, amount, source, attacker) {
  let dmg = amount;
  if (s.player.braced) dmg = Math.floor(amount / 2);
  s.player.hp -= dmg;
  log(s, `${source} hits you for ${dmg}${s.player.braced ? ' (braced)' : ''}. HP ${Math.max(0, s.player.hp)}/${s.player.maxHp}.`);
  if (s.player.braced && attacker && attacker.alive && dist(attacker, s.player) <= 1) {
    hurtMonster(s, attacker, 2, 'Your counter');
  }
  if (s.player.hp <= 0 && s.phase !== 'dead') {
    s.phase = 'dead';
    s.outcome = { won: false, title: 'THE MOUNTAIN KEEPS YOU', cause: source };
    log(s, 'Death ends the run.');
  }
  return dmg;
}

function hurtMonster(s, m, amount, source) {
  m.hp -= amount;
  if (m.hp <= 0 && m.alive) {
    m.alive = false; m.intent = null; s.kills++;
    log(s, `${source} — the ${m.name} is down. (${s.kills} kills)`);
    if (m.kind === 'B' && s.questType === 'beast' && s.phase === 'ascent') completeQuest(s);
  } else if (m.alive) {
    log(s, `${source} hits the ${m.name} for ${amount}. (${m.hp}/${m.maxHp} HP)`);
  }
}

function knockback(s, dx, dy, tiles) {
  for (let i = 0; i < tiles; i++) {
    const nx = s.player.x + dx, ny = s.player.y + dy;
    if (!passable(s, nx, ny) || monsterAt(s, nx, ny) || tileAt(s, nx, ny) === 'v') {
      s.player.hp -= 1;
      log(s, `Slammed into ${tileAt(s, nx, ny) === ':' ? 'scree' : 'rock'}: +1 damage.`);
      if (s.player.hp <= 0) hurtPlayer(s, 0, 'The mountain', null);
      return;
    }
    s.player.x = nx; s.player.y = ny;
  }
}

export function completeQuest(s) {
  log(s, s.quest.done);
  changePass(s);
  planIntents(s);
}

function pickup(s) {
  const p = s.player;
  const i = s.items.findIndex((it) => it.x === p.x && it.y === p.y);
  if (i === -1) return;
  const [item] = s.items.splice(i, 1);
  if (['lantern', 'salt', 'rope', 'crampons'].includes(item.kind)) {
    p.gear[item.kind] = true;
    if (item.kind === 'lantern') p.oil = 3;
    if (item.kind === 'salt') p.saltPouches = 3;
    log(s, `GEAR: ${item.name}. ${{
      lantern: 'The Dark Gallery (7) is lit; [1] flash blinds.',
      crampons: 'The Icefall (4) will not slide you now.',
      rope: 'The chasm in 6 can be crossed; [3] pulls a foe close.',
      salt: '[2] scatter hurts wraiths and breaks curses.',
    }[item.kind]}`);
  } else if (item.kind === 'herb' || item.kind === 'potion') {
    const heal = item.kind === 'herb' ? 4 : 7;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    log(s, `You use the ${item.name}: +${heal} HP (${p.hp}/${p.maxHp}).`);
  } else if (item.kind === 'stone') { p.stones += 2; log(s, `+2 throwing stones (${p.stones}). [F] interrupts an intent.`); }
  else if (item.kind === 'gold') { s.gold += 10; log(s, `Old coins: +10 gold (${s.gold}).`); }
}

function enterTile(s, dx, dy) {
  const p = s.player, ch = tileAt(s, p.x, p.y);
  pickup(s);
  if (ch === '+' && !s.shrineUsed) {
    s.shrineUsed = true;
    p.hp = Math.min(p.maxHp, p.hp + 6);
    if (p.gear.lantern) p.oil = 3;
    if (p.gear.salt) p.saltPouches = Math.max(p.saltPouches, 3);
    log(s, `The shrine restores you (+6 HP, oil and salt refilled).`);
  }
  if (ch === '=' && !p.gear.crampons) { // ice slides you onward
    let slid = 0;
    while (tileAt(s, p.x, p.y) === '=') {
      const nx = p.x + dx, ny = p.y + dy;
      if (tileAt(s, nx, ny) === 'O') { hurtPlayer(s, 2, 'A crevasse', null); log(s, 'You slide into a crevasse. Crampons (3) prevent this.'); break; }
      if (!passable(s, nx, ny) || monsterAt(s, nx, ny)) break;
      p.x = nx; p.y = ny; slid++;
      if (slid > 12) break;
    }
    if (slid) { log(s, `Ice! You slide ${slid} tile${slid > 1 ? 's' : ''} — crampons would hold.`); pickup(s); }
  }
  if (ch === 'v') log(s, 'On the rope over the chasm. Do not look down.');
  if (ch === '<') {
    if (s.phase === 'return') {
      s.phase = 'won';
      s.outcome = { won: true, title: 'YOU ANSWERED THE CALL', cause: s.quest.title };
      log(s, 'Down safe. The mountain lets you go — this time.');
    } else log(s, 'The trailhead. Not yet: the quest waits on the peak (9).');
  }
  s.visited.add(regionAt(p.x, p.y));
}

function monsterPhase(s) {
  const p = s.player;
  // 1) Telegraphs resolve: standing in red tiles is what hurts.
  for (const m of s.monsters) {
    if (s.phase === 'dead' || s.phase === 'won') return;
    if (!m.alive || !m.intent || m.blind > 0 || m.staggered) continue;
    const intent = m.intent;
    if (!intent.tiles.length) continue;
    const hit = intent.tiles.some((t) => t.x === p.x && t.y === p.y);
    if (intent.type === 'SHOOT' && tileAt(s, p.x, p.y) === 'T') {
      log(s, `The slinger's stone cracks into your tree. Cover works.`); continue;
    }
    if (!hit) {
      if (dist(m, p) <= 6) log(s, `The ${m.name}'s ${intent.type} misses — you read the red tiles.`);
      // Lungers/chargers end up where they aimed.
      if (['LUNGE', 'CHARGE'].includes(intent.type)) {
        const last = intent.tiles[intent.tiles.length - 1];
        const stop = { x: last.x - (intent.dx || 0), y: last.y - (intent.dy || 0) };
        if (monsterPassable(s, stop.x, stop.y) && !monsterAt(s, stop.x, stop.y) && !(stop.x === p.x && stop.y === p.y)) {
          m.x = stop.x; m.y = stop.y;
        }
      }
      continue;
    }
    if (intent.type === 'DRAIN') {
      hurtPlayer(s, m.dmg, `The wraith's drain`, m);
      m.hp = Math.min(m.maxHp, m.hp + 2);
    } else if (intent.type === 'ROAR') {
      log(s, 'The BEAST roars you backward!');
      knockback(s, intent.dx, intent.dy, 2);
    } else {
      hurtPlayer(s, m.dmg, `The ${m.name}'s ${intent.type.toLowerCase()}`, m);
      if (intent.type === 'CHARGE' || intent.type === 'BUTT') knockback(s, intent.dx, intent.dy, 2);
      if (['LUNGE', 'CHARGE'].includes(intent.type) && m.alive) {
        const bx = p.x - (intent.dx || 0), by = p.y - (intent.dy || 0);
        if (monsterPassable(s, bx, by) && !monsterAt(s, bx, by)) { m.x = bx; m.y = by; }
      }
    }
  }
  // 2) Everyone else repositions toward (or away from) you.
  for (const m of s.monsters) {
    if (!m.alive || s.phase === 'dead') continue;
    if (m.blind > 0) { m.blind--; continue; }
    if (m.staggered) { m.staggered = false; continue; }
    const d = dist(m, p);
    if (d > 9 || d <= 1) continue;
    if ((m.kind === 'b' || m.kind === 'B') && s.turn % 2 === 0) continue; // slow
    if (m.kind === 's' && d < 3) { // fall back to shooting range
      const { dx, dy } = stepToward(p, m);
      const nx = m.x + dx, ny = m.y + dy;
      if (monsterPassable(s, nx, ny) && !monsterAt(s, nx, ny)) { m.x = nx; m.y = ny; }
      continue;
    }
    if (m.kind === 'W' && p.gear.lantern && regionAt(p.x, p.y) !== 7 && s.phase === 'ascent' && d <= 3) continue;
    const path = findPath(s, m.x, m.y, p.x, p.y,
      (x, y) => monsterPassable(s, x, y) && !monsterAt(s, x, y));
    if (path && path.length > 1) { m.x = path[0].x; m.y = path[0].y; }
  }
  if (tileAt(s, p.x, p.y) === '~') hurtPlayer(s, 1, 'Meltwater cold', null);
  p.braced = false;
}

/**
 * One player turn. Refused actions (no target, no gear, blocked) cost no turn.
 * action: {type:'move',dx,dy} | {type:'brace'} | {type:'wait'} |
 *         {type:'gear',n:1|2|3} | {type:'stone'}
 */
export function act(s, action) {
  if (s.phase === 'dead' || s.phase === 'won') return { ok: false, message: 'The run is over. R restarts, N new seed.' };
  const p = s.player;
  p.braced = false;

  if (action.type === 'move') {
    const nx = p.x + action.dx, ny = p.y + action.dy;
    const target = monsterAt(s, nx, ny);
    if (target) {
      hurtMonster(s, target, strikeDamage(s, target), 'Your strike');
    } else if (tileAt(s, nx, ny) === '&') {
      setTile(s, nx, ny, '^');
      log(s, 'You take the Sun Relic (&). It is warm, and heavier than it looks.');
      completeQuest(s);
      return finishTurn(s);
    } else if (tileAt(s, nx, ny) === 'C') {
      if (p.saltPouches <= 0) return { ok: false, message: 'The Curse Idol needs salt. Salt lies in 5 Old Shrine.' };
      p.saltPouches--;
      setTile(s, nx, ny, '^');
      log(s, 'Salt hisses on the Curse Idol. The curse breaks like ice.');
      completeQuest(s);
      return finishTurn(s);
    } else if (!passable(s, nx, ny)) {
      const ch = tileAt(s, nx, ny);
      return { ok: false, message: ch === 'v' ? 'A chasm. Without the rope (5 Old Shrine) there is no crossing.'
        : ch === 'O' ? 'A crevasse. Go around, or wear crampons (3 Scree Field).'
        : ch === '%' ? 'Avalanche rubble. The old way is sealed — find the cracks.'
        : 'Rock. The pass goes another way.' };
    } else {
      p.x = nx; p.y = ny;
      enterTile(s, action.dx, action.dy);
      if (s.phase === 'won') return { ok: true };
    }
  } else if (action.type === 'brace') {
    p.braced = true;
    log(s, 'You brace: damage halved, adjacent attackers take a 2-dmg counter.');
  } else if (action.type === 'wait') {
    log(s, 'You wait and watch the red tiles.');
  } else if (action.type === 'gear' && action.n === 1) {
    if (!p.gear.lantern) return { ok: false, message: 'No lantern yet — it lies in 2 Pine Shelf.' };
    if (p.oil <= 0) return { ok: false, message: 'The lantern is dry. The shrine (5) refills oil.' };
    const near = s.monsters.filter((m) => m.alive && dist(m, p) <= 3);
    if (!near.length) return { ok: false, message: 'Flash needs a foe within 3 tiles.' };
    p.oil--;
    for (const m of near) {
      m.blind = 2; m.intent = { type: 'BLINDED', tiles: [] };
      if (m.kind === 'W') hurtMonster(s, m, 2, 'Lantern light');
    }
    log(s, `FLASH! ${near.map((m) => m.name).join(' + ')} blinded for 2 turns. Oil ${p.oil}/3.`);
  } else if (action.type === 'gear' && action.n === 2) {
    if (!p.gear.salt || p.saltPouches <= 0) return { ok: false, message: 'No salt. It lies in 5 Old Shrine.' };
    const near = s.monsters.filter((m) => m.alive && dist(m, p) <= 1);
    if (!near.length) return { ok: false, message: 'Salt scatter needs an adjacent foe.' };
    p.saltPouches--;
    for (const m of near) hurtMonster(s, m, m.kind === 'W' || m.kind === 'B' ? 6 : 4, 'Salt scatter');
    log(s, `Salt pouches left: ${p.saltPouches}.`);
  } else if (action.type === 'gear' && action.n === 3) {
    if (!p.gear.rope) return { ok: false, message: 'No rope yet — it lies in 5 Old Shrine.' };
    const target = s.monsters.filter((m) => m.alive && (m.x === p.x || m.y === p.y) &&
      dist(m, p) >= 2 && dist(m, p) <= 4 && sightClear(s, p.x, p.y, m.x, m.y))
      .sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!target) return { ok: false, message: 'Rope pull needs a foe in your row/column, 2-4 tiles away.' };
    const { dx, dy } = stepToward(target, p);
    target.x = p.x + dx; target.y = p.y + dy;
    target.staggered = true; target.intent = { type: 'STAGGERED', tiles: [] };
    log(s, `Rope pull! The ${target.name} is yanked beside you, staggered — strike it on scree/high ground.`);
  } else if (action.type === 'stone') {
    if (p.stones <= 0) return { ok: false, message: 'No stones. Scree (3) is full of them.' };
    const target = s.monsters.filter((m) => m.alive && dist(m, p) <= 6 && isVisible(s, m.x, m.y) &&
      shotClear(s, p.x, p.y, m.x, m.y)).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!target) return { ok: false, message: 'No clear throw: need a visible foe within 6, no tree/rock between.' };
    p.stones--;
    target.staggered = true; target.intent = { type: 'STAGGERED', tiles: [] };
    hurtMonster(s, target, 1, 'Your stone');
    log(s, `The ${target.name}'s ${MONSTERS[target.kind].intent} is interrupted. Stones ${p.stones}.`);
  } else {
    return { ok: false, message: 'Unknown action.' };
  }
  return finishTurn(s);
}

function finishTurn(s) {
  s.turn++;
  if (s.phase !== 'dead' && s.phase !== 'won') monsterPhase(s);
  s.player.braced = false;
  planIntents(s);
  s.visited.add(regionAt(s.player.x, s.player.y));
  return { ok: true };
}

const DIRS = [[0, -1, 'N'], [1, -1, 'NE'], [1, 0, 'E'], [1, 1, 'SE'], [0, 1, 'S'], [-1, 1, 'SW'], [-1, 0, 'W'], [-1, -1, 'NW']];

/**
 * The encounter choice, in plain numbers, for the panel. This is the tactical
 * heart of the game made legible: every option says what it costs and gains.
 */
export function encounterOptions(s) {
  const p = s.player;
  const threats = s.monsters.filter((m) => m.alive && isVisible(s, m.x, m.y) && dist(m, p) <= 7)
    .sort((a, b) => dist(a, p) - dist(b, p));
  const danger = allDanger(s);
  const inDanger = danger.has(key(p.x, p.y));
  if (!threats.length) {
    const region = regionAt(p.x, p.y);
    const next = s.phase === 'return'
      ? 'Return: cracks 8->5->2, then exit <. Night + avalanche changed the pass.'
      : `Head for region ${Math.min(9, region + 1)} ${REGION_NAMES[Math.min(9, region + 1)]}. Gear gates the danger ahead.`;
    return { title: 'NEXT MOVE', lines: [next, 'Red tiles = a telegraphed intent. Never end a turn standing in one for free.'] };
  }
  const lines = [];
  const near = threats[0];
  const intentLine = threats.filter((m) => m.intent && m.intent.tiles.length)
    .slice(0, 2).map((m) => `${m.kind} ${m.name}: ${m.intent.type} ${m.dmg} dmg`).join('  |  ');
  if (intentLine) lines.push(intentLine + (inDanger ? ' — YOU ARE IN THE RED' : ''));
  if (dist(near, p) <= 1) {
    const dmg = strikeDamage(s, near);
    lines.push(`STRIKE ${near.kind}: ${dmg} dmg${dmg >= near.hp ? ' — KILLS it, intent cancelled' : ` (${near.hp} HP), its intent still lands`}`);
  }
  // Best safe step: out of red, preferring high ground, then tree cover.
  const steps = DIRS.map(([dx, dy, name]) => ({ x: p.x + dx, y: p.y + dy, name }))
    .filter((t) => passable(s, t.x, t.y) && !monsterAt(s, t.x, t.y) && !danger.has(key(t.x, t.y)))
    .sort((a, b) => scoreTile(s, b) - scoreTile(s, a));
  if (steps.length) {
    const t = steps[0], ch = tileAt(s, t.x, t.y);
    const why = ch === '^' ? 'high ground: +1 strike next turn'
      : ch === 'T' ? 'tree cover: slinger cannot shoot you'
      : ch === ':' ? 'scree: foes striking you there slip (+1 taken by them)'
      : 'out of every red tile';
    lines.push(`STEP ${t.name} to ${ch}: ${why}`);
  }
  const worst = Math.max(...threats.map((m) => (m.intent && m.intent.tiles.length ? m.dmg : 0)), 0);
  if (worst > 0) lines.push(`BRACE [B]: take ${Math.floor(worst / 2)} not ${worst}, counter 2 if adjacent`);
  const blindable = threats.filter((m) => dist(m, p) <= 3);
  if (p.gear.lantern && p.oil > 0 && blindable.length) {
    lines.push(`FLASH [1]: blind ${blindable.map((m) => m.kind).join('+')} for 2 turns (oil ${p.oil}->${p.oil - 1})`);
  } else if (p.gear.salt && p.saltPouches > 0 && dist(near, p) <= 1) {
    lines.push(`SALT [2]: ${near.kind === 'W' ? 6 : 4} dmg to adjacent foes (pouches ${p.saltPouches})`);
  } else if (p.stones > 0) {
    lines.push(`STONE [F]: 1 dmg + interrupt ${near.kind}'s intent (stones ${p.stones})`);
  }
  return { title: 'ENCOUNTER — CHOOSE', lines: lines.slice(0, 5) };
}
function scoreTile(s, t) {
  const ch = tileAt(s, t.x, t.y);
  return (ch === '^' ? 3 : ch === 'T' ? 2 : ch === ':' ? 1 : 0);
}
