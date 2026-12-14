// input.js — keyboard turns only. One key, one turn; bump a monster to strike.

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: null, n: null, // b/n are commands below
  q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
};

/** Map a key to {action} for the rules, {command} for the shell, or null. */
export function keyToTurn(key) {
  const k = key.length === 1 ? key.toLowerCase() : key;
  if (k === '?' || k === 'Escape') return { command: 'help' };
  if (k === 'r') return { command: 'restart' };
  if (k === 'n') return { command: 'new-seed' };
  if (k === 'b') return { action: { type: 'brace' } };
  if (k === '.' || k === ' ') return { action: { type: 'wait' } };
  if (k === 'f') return { action: { type: 'stone' } };
  if (k === '1' || k === '2' || k === '3') return { action: { type: 'gear', n: Number(k) } };
  const move = MOVES[k];
  if (move) return { action: { type: 'move', dx: move[0], dy: move[1] } };
  return null;
}
