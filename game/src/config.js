// config.js — every tuning number, colour and name in one place.
// The pass is a 45x27 ASCII grid: nine 15x9 regions in a 3x3 snake, so the
// whole mountain reads at a glance and the journey order is 1 -> 9, then back.

export const MAP = { width: 45, height: 27, regionW: 15, regionH: 9 };

// Journey order -> grid position (col,row). Region 1 is bottom-left (the
// trailhead), region 9 top-right (the peak). Consecutive regions touch.
export const REGION_POS = [
  null,
  { col: 0, row: 2 }, { col: 1, row: 2 }, { col: 2, row: 2 },
  { col: 2, row: 1 }, { col: 1, row: 1 }, { col: 0, row: 1 },
  { col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 },
];

export const REGION_NAMES = [
  null, 'Trailhead', 'Pine Shelf', 'Scree Field', 'Icefall', 'Old Shrine',
  'Chasm Bridge', 'Dark Gallery', 'Summit Cairn', 'The Calling Peak',
];

export const QUESTS = {
  relic: {
    title: 'RECOVER THE RELIC',
    object: '&', objectName: 'the Sun Relic',
    verb: 'Take the Sun Relic (&) on the peak, then return to the trailhead (<).',
    done: 'Relic recovered. Now get back down alive.',
  },
  curse: {
    title: 'BREAK THE CURSE',
    object: 'C', objectName: 'the Curse Idol',
    verb: 'Scatter salt on the Curse Idol (C) on the peak, then return (<).',
    done: 'Curse broken. Now get back down alive.',
  },
  beast: {
    title: 'DRIVE OUT THE BEAST',
    object: 'B', objectName: 'the Beast of the Pass',
    verb: 'Drive out the Beast (B) on the peak, then return to the trailhead (<).',
    done: 'Beast driven out. Now get back down alive.',
  },
};

export const PLAYER = { hp: 14, strike: 3, sight: 8, darkSight: 2, lanternSight: 7 };

export const GEAR = {
  lantern:  { key: '1', name: 'Lantern',  glyph: '(', gate: 'lights 7; [1] flash blinds' },
  salt:     { key: '2', name: 'Salt',     glyph: ':', gate: '[2] 4 dmg; wraiths/curse' },
  rope:     { key: '3', name: 'Rope',     glyph: '~', gate: 'crosses chasm 6; [3] pull' },
  crampons: { key: '4', name: 'Crampons', glyph: ']', gate: 'no sliding on ice (4)' },
};

// Ordinary monsters. Each telegraphs one intent; the choice is the game.
export const MONSTERS = {
  w: { name: 'wolf',   hp: 5, dmg: 3, intent: 'LUNGE',  hint: 'lunges 2 tiles in a line' },
  s: { name: 'slinger', hp: 4, dmg: 2, intent: 'SHOOT', hint: 'shoots along a clear line; trees block' },
  g: { name: 'goat',   hp: 6, dmg: 2, intent: 'CHARGE', hint: 'charges and knocks you back 2' },
  b: { name: 'bear',   hp: 9, dmg: 3, intent: 'SMASH',  hint: 'smashes every adjacent tile' },
  W: { name: 'wraith', hp: 5, dmg: 2, intent: 'DRAIN',  hint: 'drains adjacent tiles and heals; hates light' },
  B: { name: 'BEAST',  hp: 13, dmg: 4, intent: 'MAUL',  hint: 'mauls adjacent tiles; roars you back' },
};

export const PALETTE = {
  bg: '#0d1117', panel: '#161c26', panelEdge: '#2c3a4d', ink: '#e8eef6',
  muted: '#93a5bb', accent: '#ffd75e', good: '#7ee787', bad: '#ff6b5e',
  danger: 'rgba(255,70,55,0.34)', dangerEdge: '#ff5040', night: '#0a0f1e',
  terrain: {
    '#': '#5b6b80', '.': '#a8b6c4', ',': '#6fae6a', T: '#3f9e57', '^': '#e0b45c',
    ':': '#c9a06a', '=': '#aee6ff', O: '#274b63', v: '#3a2b4d', '%': '#9a8f85',
    '~': '#4db8e8', '+': '#ffd75e', '<': '#7ee787', '!': '#ffb86b', o: '#c9d4e0',
    h: '#7ee787', $: '#ffd75e', '&': '#ffe98a', C: '#c792ff',
  },
  regionTint: ['#101722', '#101b16', '#1a1710', '#0f1a24', '#1a1626', '#171126', '#0b0e18', '#141a26', '#1d1522'],
};

export const CREDITS = 'Art: original ASCII by nullnoel13-lab; no asset pack.';
export const CONTROLS = 'Move/strike: WASD or arrows   Brace: B   Wait: .   Gear: 1-3   Stone: F   Help: ?   Restart: R   New seed: N';
