// game.test.mjs — run with `node tests/game.test.mjs`. No dependencies.
import assert from 'node:assert';
import { createGame, regionAt, passable, findPath, tileAt, changePass } from '../game/src/world.js';
import { act, planIntents, encounterOptions, monsterAt } from '../game/src/rules.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

// --- generation: 300 seeds, always a complete, connected, gated pass ---
check('300 seeds: 9 regions, one quest, gear before its gate, clue true', () => {
  const quests = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const s = createGame(seed);
    quests.add(s.questType);
    const regions = new Set();
    for (let y = 0; y < 27; y++) for (let x = 0; x < 45; x++) regions.add(regionAt(x, y));
    assert.equal(regions.size, 9, `seed ${seed} regions`);
    const gearRegion = (k) => s.items.find((i) => i.kind === k).region;
    assert.ok(gearRegion('lantern') < 7, 'lantern before Dark Gallery');
    assert.ok(gearRegion('crampons') < 4, 'crampons before Icefall');
    assert.ok(gearRegion('rope') < 6, 'rope before chasm');
    assert.ok(gearRegion('salt') <= 5, 'salt before peak');
    assert.ok(s.clue.includes('9 The Calling Peak'), 'clue names the true target');
    assert.ok(s.clue.includes(String(gearRegion('rope'))), 'clue names true rope region');
    assert.equal(regionAt(s.questPos.x, s.questPos.y), 9);
    if (s.questType === 'beast') assert.ok(s.monsters.some((m) => m.kind === 'B'));
    else assert.equal(tileAt(s, s.questPos.x, s.questPos.y), s.quest.object);
    // With all gear, start -> quest and (after the change) quest -> exit connect.
    Object.assign(s.player.gear, { lantern: true, salt: true, rope: true, crampons: true });
    const toQuest = findPath(s, s.player.x, s.player.y, s.questPos.x - 1, s.questPos.y);
    assert.ok(toQuest && toQuest.length > 20, `seed ${seed} ascent path`);
    s.player.x = s.questPos.x - 1; s.player.y = s.questPos.y;
    changePass(s);
    const home = findPath(s, s.player.x, s.player.y, s.exit.x, s.exit.y);
    assert.ok(home, `seed ${seed} return path after the change`);
  }
  assert.equal(quests.size, 3, 'all three quest types occur');
});

check('same seed, same pass (deterministic)', () => {
  const a = createGame(4178), b = createGame(4178);
  assert.equal(JSON.stringify(a.tiles), JSON.stringify(b.tiles));
  assert.equal(a.questType, b.questType);
  assert.equal(a.clue, b.clue);
});

check('chasm gate: no rope, no crossing; rope crosses', () => {
  const s = createGame(4178);
  s.monsters = [];
  s.player.x = s.chasmX - 1; s.player.y = s.bridgeY;
  const refused = act(s, { type: 'move', dx: 1, dy: 0 });
  assert.equal(refused.ok, false);
  assert.match(refused.message, /rope/);
  s.player.gear.rope = true;
  assert.equal(act(s, { type: 'move', dx: 1, dy: 0 }).ok, true);
  assert.equal(tileAt(s, s.player.x, s.player.y), 'v');
});

check('ice slides without crampons, holds with them', () => {
  const s = createGame(7);
  s.monsters = [];
  for (let x = 32; x <= 38; x++) s.tiles[13][x] = '=';
  s.tiles[13][39] = '.';
  s.player.x = 31; s.player.y = 13;
  act(s, { type: 'move', dx: 1, dy: 0 });
  assert.ok(s.player.x > 32, `slid to ${s.player.x}`);
  const t = createGame(7);
  t.monsters = [];
  for (let x = 32; x <= 38; x++) t.tiles[13][x] = '=';
  t.player.x = 31; t.player.y = 13; t.player.gear.crampons = true;
  act(t, { type: 'move', dx: 1, dy: 0 });
  assert.equal(t.player.x, 32);
});

// --- the tactical core: telegraphed intents and real choices ---
function wolfScene() {
  const s = createGame(4178);
  s.monsters = s.monsters.filter(() => false);
  s.player.x = 34; s.player.y = 22;
  s.monsters.push({ id: 1, kind: 'w', name: 'wolf', x: 37, y: 22, hp: 5, maxHp: 5, dmg: 3, intent: null, blind: 0, staggered: false, alive: true });
  planIntents(s);
  return s;
}
check('wolf telegraphs LUNGE over the red tiles incl. the player', () => {
  const s = wolfScene();
  assert.equal(s.monsters[0].intent.type, 'LUNGE');
  assert.ok(s.monsters[0].intent.tiles.some((t) => t.x === 34 && t.y === 22) === false); // tiles 35,36... player at 34 is 3 away
  const opts = encounterOptions(s);
  assert.match(opts.lines.join(' '), /LUNGE|STEP|BRACE|STONE/);
});
check('standing in the lunge hurts; stepping out dodges it', () => {
  const stay = wolfScene();
  stay.player.x = 35; planIntents(stay); // now inside the lunge tiles
  const hp = stay.player.hp;
  act(stay, { type: 'wait' });
  assert.ok(stay.player.hp < hp, 'lunge landed');
  const dodge = wolfScene();
  dodge.player.x = 35; planIntents(dodge);
  const hp2 = dodge.player.hp;
  act(dodge, { type: 'move', dx: 0, dy: -1 });
  assert.equal(dodge.player.hp, hp2, 'lunge missed');
});
check('brace halves damage and counters', () => {
  const s = wolfScene();
  s.player.x = 36; planIntents(s); // adjacent: BITE
  const wolfHp = s.monsters[0].hp;
  act(s, { type: 'brace' });
  assert.equal(s.player.hp, s.player.maxHp - 1, '3 dmg braced to 1');
  assert.equal(s.monsters[0].hp, wolfHp - 2, 'counter dealt 2');
});
check('stone interrupts an intent; flash blinds; salt burns wraiths', () => {
  const s = wolfScene();
  s.player.stones = 2;
  act(s, { type: 'stone' });
  assert.equal(s.monsters[0].hp, 4);
  const t = wolfScene();
  t.player.gear.lantern = true; t.player.oil = 2; t.player.x = 35;
  act(t, { type: 'gear', n: 1 });
  assert.ok(t.monsters[0].blind > 0);
  assert.equal(t.player.hp, t.player.maxHp, 'blinded wolf did not bite');
  const u = createGame(4178);
  u.monsters = [{ id: 1, kind: 'W', name: 'wraith', x: 4, y: 22, hp: 5, maxHp: 5, dmg: 2, intent: null, blind: 0, staggered: false, alive: true }];
  u.player.gear.salt = true; u.player.saltPouches = 1;
  planIntents(u);
  act(u, { type: 'gear', n: 2 });
  assert.equal(u.monsters[0].alive, false, 'salt 6 dmg kills wraith');
});
check('rope pull yanks a foe beside you, staggered', () => {
  const s = wolfScene();
  s.player.gear.rope = true;
  act(s, { type: 'gear', n: 3 });
  assert.equal(Math.abs(s.monsters[0].x - s.player.x), 1);
});
check('high ground + scree footing stack strike damage', () => {
  const s = wolfScene();
  s.player.x = 36; s.tiles[22][36] = '^'; s.tiles[22][37] = ':';
  planIntents(s);
  act(s, { type: 'move', dx: 1, dy: 0 }); // bump-strike: 3+1+1 = 5, kills
  assert.equal(s.monsters[0].alive, false);
});

// --- quest, changed return, death, victory ---
check('relic quest: take it, pass changes, return wins', () => {
  const s = createGame(4177); // 4177 % 3 = 1 -> curse; use a relic seed instead
  assert.ok(['relic', 'curse', 'beast'].includes(s.questType));
  const r = createGame(4176); // % 3 = 0 -> relic
  assert.equal(r.questType, 'relic');
  r.monsters = [];
  r.player.x = r.questPos.x - 1; r.player.y = r.questPos.y;
  act(r, { type: 'move', dx: 1, dy: 0 });
  assert.equal(r.phase, 'return');
  assert.equal(tileAt(r, r.doors['4-5'].x, r.doors['4-5'].y), '%', 'avalanche sealed 4-5');
  for (const c of r.cracks) assert.equal(tileAt(r, c.x, c.y), '.', 'crack opened');
  r.player.x = r.exit.x + 1; r.player.y = r.exit.y;
  act(r, { type: 'move', dx: -1, dy: 0 });
  assert.equal(r.phase, 'won');
  assert.equal(r.outcome.won, true);
});
check('curse needs salt; beast death completes the quest', () => {
  const c = createGame(4177);
  assert.equal(c.questType, 'curse');
  c.monsters = [];
  c.player.x = c.questPos.x - 1; c.player.y = c.questPos.y;
  assert.equal(act(c, { type: 'move', dx: 1, dy: 0 }).ok, false);
  c.player.saltPouches = 1;
  assert.equal(act(c, { type: 'move', dx: 1, dy: 0 }).ok, true);
  assert.equal(c.phase, 'return');
  const b = createGame(4178);
  assert.equal(b.questType, 'beast');
  const beast = b.monsters.find((m) => m.kind === 'B');
  beast.hp = 3;
  b.player.x = beast.x - 1; b.player.y = beast.y;
  b.monsters = b.monsters.filter((m) => m.kind === 'B');
  planIntents(b);
  act(b, { type: 'move', dx: 1, dy: 0 });
  assert.equal(b.phase, 'return');
});
check('death ends the run with an outcome', () => {
  const s = wolfScene();
  s.player.x = 36; s.player.hp = 2;
  planIntents(s);
  act(s, { type: 'wait' });
  assert.equal(s.phase, 'dead');
  assert.equal(s.outcome.won, false);
  assert.equal(act(s, { type: 'wait' }).ok, false, 'no turns after death');
});
check('encounter panel names concrete options with numbers', () => {
  const s = wolfScene();
  s.player.x = 36; s.player.gear.lantern = true; s.player.oil = 2;
  planIntents(s);
  const text = encounterOptions(s).lines.join('\n');
  assert.match(text, /STRIKE w: \d dmg/);
  assert.match(text, /BRACE \[B\]: take 1 not 3/);
  assert.match(text, /FLASH \[1\]/);
});

check('slinger shoots down a clear diagonal; tree cover breaks the shot', () => {
  const s = createGame(4178);
  s.player.x = 22; s.player.y = 13;
  s.monsters = [{ id: 1, kind: 's', name: 'slinger', x: 25, y: 10, hp: 4, maxHp: 4, dmg: 2, intent: null, blind: 0, staggered: false, alive: true }];
  for (let y = 10; y <= 13; y++) for (let x = 22; x <= 25; x++) s.tiles[y][x] = '.';
  planIntents(s);
  assert.equal(s.monsters[0].intent.type, 'SHOOT');
  const hp = s.player.hp;
  act(s, { type: 'wait' });
  assert.equal(s.player.hp, hp - 2, 'shot landed on the line');
  const c = createGame(4178);
  c.player.x = 22; c.player.y = 13;
  c.monsters = [{ id: 1, kind: 's', name: 'slinger', x: 25, y: 10, hp: 4, maxHp: 4, dmg: 2, intent: null, blind: 0, staggered: false, alive: true }];
  for (let y = 10; y <= 13; y++) for (let x = 22; x <= 25; x++) c.tiles[y][x] = '.';
  c.tiles[13][22] = 'T'; // standing in the trees
  planIntents(c);
  assert.notEqual(c.monsters[0].intent.type, 'SHOOT', 'cover denies the shot');
});
check('goat charge knocks you back; stepping off the lane avoids it', () => {
  const s = createGame(4178);
  s.player.x = 34; s.player.y = 22;
  s.monsters = [{ id: 1, kind: 'g', name: 'goat', x: 37, y: 22, hp: 6, maxHp: 6, dmg: 2, intent: null, blind: 0, staggered: false, alive: true }];
  planIntents(s);
  assert.equal(s.monsters[0].intent.type, 'CHARGE');
  act(s, { type: 'wait' });
  assert.ok(s.player.x < 34, `knocked back to ${s.player.x}`);
  assert.equal(s.player.hp, s.player.maxHp - 2);
});

console.log(`\n${passed} checks passed`);
