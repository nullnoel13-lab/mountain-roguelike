// render.js — draws the ASCII pass and the decision panel on one 1280x720
// canvas. Terrain is surveyed (always dimly known); monsters, items and red
// intent tiles appear only in sight, so the map reads at a glance while the
// danger stays a matter of position. Panel text is sized to stay readable
// when a screenshot is shrunk.

import { MAP, REGION_NAMES, REGION_POS, GEAR, PALETTE, CREDITS, CONTROLS } from './config.js';
import { tileAt, regionAt, regionRect, isVisible, key } from './world.js';
import { allDanger, encounterOptions, monsterAt } from './rules.js';

export const VIEW = { width: 1280, height: 720 };
const MAP_X = 14, MAP_Y = 62, CELL_W = 18, CELL_H = 21;
const PANEL_X = 842, PANEL_W = 424;
const MONO = 'Consolas, "DejaVu Sans Mono", monospace';
const MONSTER_COLORS = { w: '#ff9f43', s: '#ffe066', g: '#d9b380', b: '#ff7b6b', W: '#c792ff', B: '#ff4040' };

function wrap(ctx, text, maxWidth) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}
function text(ctx, str, x, y, { size = 14, color = PALETTE.ink, bold = false, align = 'left' } = {}) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${MONO}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
  return ctx.measureText(str).width;
}
function wrapped(ctx, str, x, y, maxWidth, opts = {}) {
  const size = opts.size || 14, lh = opts.lineHeight || size + 4;
  const lines = wrap(ctx, str, maxWidth);
  lines.forEach((line, i) => text(ctx, line, x, y + i * lh, opts));
  return y + lines.length * lh;
}
function heading(ctx, str, x, y) {
  text(ctx, str, x, y, { size: 15, color: PALETTE.accent, bold: true });
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(x, y + 5, PANEL_W - 28, 1);
  return y + 24;
}

function drawMap(ctx, s) {
  const danger = allDanger(s);
  const night = s.phase === 'return';
  for (let n = 1; n <= 9; n++) {
    const r = regionRect(n);
    ctx.fillStyle = PALETTE.regionTint[n - 1];
    ctx.fillRect(MAP_X + r.x0 * CELL_W, MAP_Y + r.y0 * CELL_H, MAP.regionW * CELL_W, MAP.regionH * CELL_H);
  }
  ctx.font = `bold 16px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 0; y < MAP.height; y++) {
    for (let x = 0; x < MAP.width; x++) {
      const ch = tileAt(s, x, y);
      const px = MAP_X + x * CELL_W, py = MAP_Y + y * CELL_H;
      const vis = isVisible(s, x, y);
      if (danger.has(key(x, y))) {
        ctx.fillStyle = PALETTE.danger;
        ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
        ctx.strokeStyle = PALETTE.dangerEdge;
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 1.5, py + 1.5, CELL_W - 3, CELL_H - 3);
      }
      if (ch === '.' && !vis) continue;
      ctx.globalAlpha = vis ? 1 : (night ? 0.34 : 0.42);
      ctx.fillStyle = PALETTE.terrain[ch] || '#a8b6c4';
      if (ch === '#') { ctx.fillStyle = vis ? '#46566b' : '#2c3646'; ctx.fillRect(px, py, CELL_W, CELL_H); }
      else ctx.fillText(ch, px + CELL_W / 2, py + CELL_H / 2 + 1);
      ctx.globalAlpha = 1;
    }
  }
  // Region labels: number + name, so 1..9 is never in doubt.
  for (let n = 1; n <= 9; n++) {
    const r = regionRect(n);
    const label = `${n} ${REGION_NAMES[n].toUpperCase()}`;
    ctx.font = `bold 10px ${MONO}`;
    const w = ctx.measureText(label).width + 8;
    ctx.fillStyle = 'rgba(8,11,16,0.78)';
    ctx.fillRect(MAP_X + r.x0 * CELL_W + 2, MAP_Y + r.y0 * CELL_H + 2, w, 14);
    text(ctx, label, MAP_X + r.x0 * CELL_W + 6, MAP_Y + r.y0 * CELL_H + 13,
      { size: 10, color: regionAt(s.player.x, s.player.y) === n ? PALETTE.accent : PALETTE.muted, bold: true });
  }
  // Items and monsters: only in sight.
  ctx.font = `bold 16px ${MONO}`;
  ctx.textAlign = 'center';
  for (const item of s.items) {
    if (!isVisible(s, item.x, item.y)) continue;
    ctx.fillStyle = '#ffe98a';
    ctx.fillText(item.glyph, MAP_X + item.x * CELL_W + CELL_W / 2, MAP_Y + item.y * CELL_H + CELL_H / 2 + 1);
  }
  for (const m of s.monsters) {
    if (!m.alive || !isVisible(s, m.x, m.y)) continue;
    const px = MAP_X + m.x * CELL_W, py = MAP_Y + m.y * CELL_H;
    ctx.font = `bold ${m.kind === 'B' ? 20 : 17}px ${MONO}`;
    ctx.fillStyle = MONSTER_COLORS[m.kind] || '#ff6b5e';
    ctx.fillText(m.kind, px + CELL_W / 2, py + CELL_H / 2 + 1);
    ctx.fillStyle = '#40160f';
    ctx.fillRect(px + 2, py + CELL_H - 4, CELL_W - 4, 3);
    ctx.fillStyle = m.hp > m.maxHp / 2 ? PALETTE.good : PALETTE.bad;
    ctx.fillRect(px + 2, py + CELL_H - 4, (CELL_W - 4) * Math.max(0, m.hp / m.maxHp), 3);
    if (m.blind > 0 || m.staggered) text(ctx, '*', px + CELL_W - 3, py + 8, { size: 12, color: PALETTE.accent, bold: true });
  }
  // The adventurer.
  const px = MAP_X + s.player.x * CELL_W, py = MAP_Y + s.player.y * CELL_H;
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px + CELL_W / 2, py + CELL_H / 2, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `bold 19px ${MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('@', px + CELL_W / 2, py + CELL_H / 2 + 1);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(MAP_X - 1.5, MAP_Y - 1.5, MAP.width * CELL_W + 3, MAP.height * CELL_H + 3);
}

function drawMinimap(ctx, s, x, y) {
  for (let n = 1; n <= 9; n++) {
    const { col, row } = REGION_POS[n];
    const cx = x + col * 36, cy = y + row * 24;
    const here = regionAt(s.player.x, s.player.y) === n;
    ctx.fillStyle = here ? '#4a3d14' : s.visited.has(n) ? '#22314a' : '#141a26';
    ctx.fillRect(cx, cy, 33, 21);
    ctx.strokeStyle = here ? PALETTE.accent : PALETTE.panelEdge;
    ctx.strokeRect(cx + 0.5, cy + 0.5, 32, 20);
    text(ctx, String(n) + (n === 9 ? '*' : n === 1 ? '<' : ''), cx + 16, cy + 15,
      { size: 12, color: here ? PALETTE.accent : PALETTE.ink, bold: true, align: 'center' });
  }
}

function drawPanel(ctx, s) {
  const x = PANEL_X + 14, w = PANEL_W - 28;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(PANEL_X, MAP_Y, PANEL_W, 648);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(PANEL_X + 0.5, MAP_Y + 0.5, PANEL_W - 1, 647);
  let y = MAP_Y + 26;
  const region = regionAt(s.player.x, s.player.y);
  text(ctx, `REGION ${region}/9  ${REGION_NAMES[region]}`, x, y, { size: 16, bold: true, color: PALETTE.ink });
  drawMinimap(ctx, s, PANEL_X + PANEL_W - 122, MAP_Y + 10);
  y += 22;
  text(ctx, s.phase === 'return' ? 'PHASE: RETURN — pass changed' : 'PHASE: ASCENT', x, y,
    { size: 13, color: s.phase === 'return' ? PALETTE.bad : PALETTE.good, bold: true });
  y += 28;

  y = heading(ctx, `QUEST — ${s.quest.title}`, x, y);
  y = wrapped(ctx, s.phase === 'return' ? s.quest.done + ' Exit is < in 1 Trailhead.' : s.quest.verb, x, y, w, { size: 14 });
  y += 8;
  y = heading(ctx, 'CLUE — TRUE (CARVED SIGN)', x, y);
  y = wrapped(ctx, s.clue.replace(/^Carved sign \(true\): /, ''), x, y, w, { size: 13, color: '#cfe3ff', lineHeight: 16 });
  y += 8;
  y = heading(ctx, 'GEAR — IT OPENS THE WAY', x, y);
  for (const [kind, def] of Object.entries(GEAR)) {
    const have = s.player.gear[kind];
    const extra = kind === 'lantern' && have ? ` oil ${s.player.oil}/3`
      : kind === 'salt' && have ? ` x${s.player.saltPouches}` : '';
    text(ctx, `${have ? '[x]' : '[ ]'} ${def.name}${extra}`, x, y,
      { size: 14, bold: have, color: have ? PALETTE.good : PALETTE.muted });
    text(ctx, def.gate, x + 178, y, { size: 12, color: PALETTE.muted });
    y += 19;
  }
  text(ctx, `Stones [F] x${s.player.stones} — 1 dmg + interrupt an intent`, x, y, { size: 12.5, color: PALETTE.muted });
  y += 26;

  const enc = encounterOptions(s);
  ctx.font = `13.5px ${MONO}`;
  const encHeight = 34 + enc.lines.reduce((sum, line) => sum + wrap(ctx, '• ' + line, w).length * 16 + 3, 0);
  const boxY = y - 18;
  ctx.fillStyle = '#241a10';
  ctx.fillRect(x - 6, boxY, w + 12, encHeight);
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 6, boxY, w + 12, encHeight);
  text(ctx, enc.title, x, y, { size: 15, color: PALETTE.accent, bold: true });
  y += 22;
  for (const line of enc.lines) {
    y = wrapped(ctx, '• ' + line, x, y, w, { size: 13.5, lineHeight: 16 });
    y += 3;
  }
  y = boxY + encHeight + 24;
  y = heading(ctx, 'LOG', x, y);
  for (const line of s.log.slice(0, 2)) {
    y = wrapped(ctx, line.length > 46 ? line.slice(0, 45) + '…' : line, x, y, w, { size: 12.5, color: PALETTE.muted, lineHeight: 15 });
  }
  wrapped(ctx, CREDITS, x, MAP_Y + 624, w, { size: 11, color: PALETTE.muted, lineHeight: 14 });
}

function drawTop(ctx, s) {
  ctx.fillStyle = '#101722';
  ctx.fillRect(0, 0, VIEW.width, 52);
  text(ctx, 'WHEN THE MOUNTAIN CALLS', 16, 34, { size: 25, bold: true, color: PALETTE.accent });
  text(ctx, 'the ASCII roguelike', 408, 34, { size: 15, color: PALETTE.muted });
  const p = s.player;
  text(ctx, `SEED ${s.seed}   TURN ${s.turn}   GOLD ${s.gold}   KILLS ${s.kills}`, 640, 22, { size: 14, color: PALETTE.ink, bold: true });
  text(ctx, `HP ${Math.max(0, p.hp)}/${p.maxHp}`, 640, 42, { size: 14, bold: true, color: p.hp <= 4 ? PALETTE.bad : PALETTE.good });
  ctx.fillStyle = '#33231f';
  ctx.fillRect(730, 30, 220, 12);
  ctx.fillStyle = p.hp <= 4 ? PALETTE.bad : PALETTE.good;
  ctx.fillRect(730, 30, 220 * Math.max(0, p.hp / p.maxHp), 12);
  text(ctx, '@ = you   red = intent   ^ high   T cover   : scree   = ice   v chasm', 966, 42, { size: 12, color: PALETTE.muted });
}

function drawOutcome(ctx, s) {
  const o = s.outcome;
  ctx.fillStyle = 'rgba(5,8,13,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const bx = 300, by = 120, bw = 680, bh = 430;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = o.won ? PALETTE.good : PALETTE.bad;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, bw, bh);
  let y = by + 64;
  text(ctx, o.won ? 'QUEST COMPLETE — RETURNED' : 'RUN ENDED — DEATH', bx + bw / 2, y,
    { size: 17, color: o.won ? PALETTE.good : PALETTE.bad, bold: true, align: 'center' });
  y += 48;
  text(ctx, o.title, bx + bw / 2, y, { size: 34, bold: true, color: PALETTE.accent, align: 'center' });
  y += 40;
  const lines = [
    `Outcome: ${o.won ? s.quest.title + ' — settled, and you came back down.' : 'Killed by ' + o.cause + '. Death ends the run.'}`,
    `Seed ${s.seed}   Quest: ${s.quest.title}   Turns: ${s.turn}`,
    `Regions visited: ${s.visited.size}/9   Kills: ${s.kills}   Gold: ${s.gold}   HP left: ${Math.max(0, s.player.hp)}/${s.player.maxHp}`,
    `Gear carried: ${Object.entries(s.player.gear).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none'}`,
    'The pass changed on the way back: night, avalanche,',
    'meltwater, new cracks, fresh hunters.',
    '',
    'R — same seed again      N — new seed      ? — help',
  ];
  for (const line of lines) {
    text(ctx, line, bx + bw / 2, y, { size: 16, color: PALETTE.ink, align: 'center' });
    y += 30;
  }
  text(ctx, CREDITS, bx + bw / 2, by + bh - 24, { size: 12, color: PALETTE.muted, align: 'center' });
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(5,8,13,0.88)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const bx = 240, by = 70, bw = 800, bh = 560;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = PALETTE.accent;
  ctx.strokeRect(bx, by, bw, bh);
  let y = by + 48;
  text(ctx, 'HOW TO ANSWER THE CALL', bx + 36, y, { size: 26, bold: true, color: PALETTE.accent });
  y += 42;
  const lines = [
    'Cross nine seeded regions (1 Trailhead -> 9 The Calling Peak),',
    'settle the seed\'s one quest, then return to < . Death ends the run.',
    'The carved clue is always true. Gear gates the danger:',
    '  crampons (3) for the Icefall, rope (5) for the chasm (6),',
    '  lantern (2) for the Dark Gallery (7), salt (5) for wraiths/curse.',
    '',
    'Every monster telegraphs its intent in RED TILES before it acts:',
    '  w wolf LUNGE (line)    s slinger SHOOT (line; T tree = cover)',
    '  g goat CHARGE + knockback    b bear SMASH (all adjacent)',
    '  W wraith DRAIN (ring; hates lantern light)',
    'Your choice each turn: strike, step to ^ high ground (+1 dmg) or',
    'cover, BRACE [B] (half dmg + counter), FLASH [1] blind, SALT [2],',
    'ROPE [3] pull a foe onto bad footing, STONE [F] interrupt.',
    'Foes on : scree or = ice take +1. Ice slides you without crampons.',
    '',
    'After the quest the pass changes: night, avalanche seals the old',
    'door, ice melts, cracks open 8->5->2, fresh hunters take the trail.',
    '',
    CONTROLS,
    CREDITS,
    'Press ? or Esc to close.',
  ];
  for (const line of lines) { text(ctx, line, bx + 36, y, { size: 15.5 }); y += 26; }
}

export function draw(ctx, s, ui = {}) {
  ctx.fillStyle = s.phase === 'return' ? PALETTE.night : PALETTE.bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawTop(ctx, s);
  drawMap(ctx, s);
  drawPanel(ctx, s);
  // Message strip under the map.
  const msg = ui.message || s.log[0] || '';
  ctx.fillStyle = '#101722';
  ctx.fillRect(MAP_X, MAP_Y + MAP.height * CELL_H + 8, MAP.width * CELL_W, 62);
  wrapped(ctx, msg, MAP_X + 12, MAP_Y + MAP.height * CELL_H + 30, MAP.width * CELL_W - 24,
    { size: 15, color: PALETTE.accent, lineHeight: 18 });
  text(ctx, CONTROLS, MAP_X + 12, MAP_Y + MAP.height * CELL_H + 62, { size: 11.5, color: PALETTE.muted });
  if (s.banner) {
    ctx.fillStyle = 'rgba(60,16,10,0.92)';
    ctx.fillRect(MAP_X + 55, MAP_Y + 12, 700, 36);
    ctx.strokeStyle = PALETTE.bad;
    ctx.strokeRect(MAP_X + 55, MAP_Y + 12, 700, 36);
    text(ctx, s.banner, MAP_X + 405, MAP_Y + 36, { size: 15.5, bold: true, color: '#ffd9d4', align: 'center' });
  }
  if (ui.help) drawHelp(ctx);
  else if (s.outcome) drawOutcome(ctx, s);
}
