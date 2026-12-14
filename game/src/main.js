// main.js — boot and shell: seed from the URL, keyboard turns, restart.
// All rules live in rules.js, all drawing in render.js; this file only wires.

import { createGame } from './world.js';
import { act, planIntents } from './rules.js';
import { draw, VIEW } from './render.js';
import { keyToTurn } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);

let seed = Number(params.get('seed')) || 4178;
let state = params.get('shot') ? stageShot(params.get('shot'), seed) : fresh(seed);
let ui = { help: false, message: '' };

function fresh(s) {
  const game = createGame(s);
  planIntents(game);
  return game;
}
function paint() {
  draw(ctx, state, ui);
  status.textContent = ui.message || state.log[0] || '';
}
paint();

addEventListener('keydown', (event) => {
  const turn = keyToTurn(event.key);
  if (!turn) return;
  event.preventDefault();
  if (turn.command === 'help') { ui.help = !ui.help; paint(); return; }
  if (ui.help) { ui.help = false; paint(); return; }
  if (turn.command === 'restart') { state = fresh(seed); ui.message = `Seed ${seed} again. The clue is still true.`; paint(); return; }
  if (turn.command === 'new-seed') {
    seed = Math.floor(Math.random() * 900000) + 1;
    state = fresh(seed);
    ui.message = `New seed ${seed}: a new quest, a new pass.`;
    paint(); return;
  }
  state.banner = null;
  const result = act(state, turn.action);
  ui.message = result.ok ? '' : result.message;
  paint();
});
