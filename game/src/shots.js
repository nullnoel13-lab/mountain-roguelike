// shots.js — the four screenshot scenes behind ?shot=cover|encounter|return|end.
// Each stages a state reachable in ordinary play (same generator, same rules,
// same renderer) so the frame is a real render of the game's own code: the
// cover mid-ascent, an ordinary encounter with its choice, the changed pass
// on the way back, and the run's outcome.

import { createGame, setTile, changePass } from './world.js';
import { planIntents } from './rules.js';

function clearAround(s, cx, cy, radius) {
  s.monsters = s.monsters.filter((m) => Math.abs(m.x - cx) + Math.abs(m.y - cy) > radius);
  s.items = s.items.filter((i) => Math.abs(i.x - cx) + Math.abs(i.y - cy) > 2);
}
function place(s, kind, x, y, hp) {
  const defs = { w: ['wolf', 5, 3], s: ['slinger', 4, 2], g: ['goat', 6, 2], b: ['bear', 9, 3], W: ['wraith', 5, 2] };
  const [name, maxHp, dmg] = defs[kind];
  s.monsters.push({
    id: 900 + s.monsters.length, kind, name, x, y, hp: hp || maxHp, maxHp, dmg,
    intent: null, blind: 0, staggered: false, alive: true,
  });
}
function equip(s, gear, { oil = 3, salt = 3, stones = 3 } = {}) {
  Object.assign(s.player.gear, gear);
  s.player.oil = gear.lantern ? oil : 0;
  s.player.saltPouches = gear.salt ? salt : 0;
  s.player.stones = stones;
}

export function stageShot(name, seed) {
  const s = createGame(seed);
  s.banner = null;
  if (name === 'encounter') {
    // Region 5, Old Shrine: bear smash + wolf lunge + slinger line, all at once.
    clearAround(s, 22, 13, 9);
    s.items = s.items.filter((i) => Math.abs(i.x - 22) + Math.abs(i.y - 13) > 7);
    s.player.x = 22; s.player.y = 13; s.player.hp = 9; s.turn = 87; s.kills = 4; s.gold = 20;
    equip(s, { lantern: true, crampons: true, rope: true, salt: true }, { oil: 2, salt: 2 });
    setTile(s, 21, 12, '^'); setTile(s, 21, 14, 'T'); setTile(s, 22, 13, ':');
    place(s, 'b', 23, 13, 6); place(s, 'w', 19, 13, 5); place(s, 's', 25, 10, 4);
    s.visited = new Set([1, 2, 3, 4, 5]);
    s.log = ['Three intents at once. The red tiles are the whole argument.',
      'GEAR: Rope. The chasm in 6 can be crossed; [3] pulls a foe close.'];
  } else if (name === 'return') {
    // Quest settled on the peak; night, avalanche and cracks on the way down.
    equip(s, { lantern: true, crampons: true, rope: true, salt: true }, { oil: 1, salt: 1, stones: 2 });
    s.player.x = 22; s.player.y = 5; s.player.hp = 8; s.turn = 164; s.kills = 9; s.gold = 30;
    s.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    changePass(s);
    clearAround(s, 22, 5, 6);
    setTile(s, 21, 4, '^'); setTile(s, 22, 5, '.');
    place(s, 'W', 25, 5, 5); place(s, 'w', 19, 5, 4);
    s.log = ['THE PASS HAS CHANGED — night, avalanche, new cracks. Get back to < .',
      s.quest.done, 'A crack opened 8->5 and 5->2. The old 4-5 door is sealed (%)'];
  } else if (name === 'end') {
    equip(s, { lantern: true, crampons: true, rope: true, salt: true }, { oil: 1, salt: 1, stones: 2 });
    s.player.x = 2; s.player.y = 22; s.player.hp = 6; s.turn = 201; s.kills = 11; s.gold = 40;
    s.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    s.phase = 'won';
    s.outcome = { won: true, title: 'YOU ANSWERED THE CALL', cause: s.quest.title };
    s.log = ['Down safe. The mountain lets you go — this time.'];
  } else {
    // Cover: region 3 Scree Field, first gear in hand, a wolf lining up.
    clearAround(s, 34, 22, 8);
    s.player.x = 34; s.player.y = 22; s.player.hp = 12; s.turn = 38; s.kills = 1; s.gold = 10;
    equip(s, { lantern: true, crampons: true, rope: false, salt: false }, { oil: 3, stones: 4 });
    setTile(s, 33, 21, '^'); setTile(s, 34, 22, ':'); setTile(s, 35, 21, 'T');
    place(s, 'w', 36, 22, 5); place(s, 'g', 38, 20, 6);
    s.visited = new Set([1, 2, 3]);
    s.log = ['A wolf lines up its lunge. Step to ^, brace, or flash it blind.',
      'GEAR: Crampons. The Icefall (4) will not slide you now.'];
  }
  planIntents(s);
  return s;
}
