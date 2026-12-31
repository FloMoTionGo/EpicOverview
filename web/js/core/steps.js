// The steps of a round, in canvas order (rows "Round tab, …" on the canvas).
// Content and widgets live in web/js/views/round.js; this file holds order, labels and modes only.
//
// Ids are fixed names, not positions: saved games, per-step records, the Log and replays store them. A step that
// leaves the round keeps its id retired (see RETIRED), and the labels ("Westeros 2") count only the steps in use.
// Which steps a game has depends on its line-up (core/setup.js): ask stepsOf(game) and stepById(id, game).
import { on, vassalsOf, roundsOf, withExtra, isPlayer, setupOf } from './setup.js';

// [id, title, mode, modeText, inPlay(game)]; title and modeText may be functions of the game
const P = (phase, short, list) => list.map(([id, title, mode, modeText, inPlay]) => ({ id, phase, short, title, mode, modeText, inPlay }));
const tactics = (g) => on(g, 'tactics');
const REVEAL = 'Reveal the card, then resolve it.';   // face down a step says nothing about the card

export const STEPS = [
  ...P('Westeros', 'W', [
    ['W1', (g) => (on(g, 'wins') ? 'Advance the hold counters' : 'Start of the round'), 'all', 'At the board, before any card is drawn.', (g) => on(g, 'wins') || withExtra(g, 'cards').length > 0],
    ['WC', 'Westeros cards', 'all', 'At the table: reveal the cards, then resolve them in order.', (g) => !on(g, 'westeros')],
    ['W3', 'Deck I', 'all', REVEAL, (g) => on(g, 'westeros')],
    ['W4', 'Deck II', 'all', REVEAL, (g) => on(g, 'westeros')],
    ['W5', 'Deck III', 'all', REVEAL, (g) => on(g, 'westeros')],
    ['W6', 'Deck IV', 'all', REVEAL, (g) => on(g, 'westeros')],
    ['WT', 'Targaryen deck', 'one', 'Reveal the card; Targaryen resolves it.', (g) => on(g, 'westeros') && isPlayer(g, 'targaryen')],
    ['W7', 'Small Council: swap House cards', 'all', 'Only in a Westeros phase without a bid.', (g) => on(g, 'council')]
  ]),
  ...P('Diplomacy', 'D', [
    ['D1', (g) => (whispers(g) ? 'Start of phase: Master of Whispers' : 'Start of phase: ravens'), 'one', (g) => (whispers(g) ? 'The Master of Whispers draws first.' : 'Messages, all phase long.'), (g) => on(g, 'diplomacy') || whispers(g)],
    ['D2', (g) => (on(g, 'hostages') ? 'Diplomatic bonus and hostage income' : 'Diplomatic bonus'), 'all', 'Everyone takes their Power at once.', (g) => on(g, 'diplomacy')],
    ['D3', 'Executions', 'turn', 'Hostage holders, in reverse Throne order at the table.', (g) => on(g, 'hostages')],
    ['DL', 'Change levels, propose marriages', 'all', 'Everyone negotiates; record it on the Relations tab.', (g) => on(g, 'diplomacy') && !on(g, 'anytime')],
    ['D5', 'Loan interest', 'all', 'Everyone with a Gold loan, at once.', (g) => on(g, 'loans')],
    ['D6', 'New loans', 'turn', 'Throne order at the table. Each house decides once.', (g) => on(g, 'loans')]
  ]),
  ...P('Planning', 'P', [
    ['P0', 'Vassals: who commands whom', 'turn', 'Throne order at the table.', (g) => vassalsOf(g).length > 0],
    ['P1', 'Blade bans an order type', 'one', 'The holder of the Valyrian Steel Blade.', tactics],
    ['P2', (g) => (tactics(g) ? 'Assign orders, pick a Tactic' : 'Assign orders'), 'all', 'Handled at the table: everyone at once, in secret.'],
    ['P3', (g) => (tactics(g) ? 'Reveal orders and Tactics' : 'Reveal orders'), 'all', 'Everyone flips at the same time.'],
    ['P4', 'Immediate Tactic effects', 'turn', 'Handled at the table, in Sword order.', tactics],
    ['P5', 'Messenger Raven', 'one', 'The holder of the Messenger Raven.']
  ]),
  ...P('Action', 'A', [
    ['A1', 'Raid orders', 'turn', 'Handled at the table: Throne order, one Raid each, round and round.'],
    ['A2', 'March orders', 'turn', 'Throne order, one March order each, until none are left.'],
    ['A3', 'Consolidate Power', 'turn', 'Handled at the table: Throne order, one order each, round and round.'],
    ['A4', 'Gain Power and supply', 'all', 'Everyone at once, in this order.', (g) => on(g, 'gold')],
    ['A5', 'Spend Gold', 'turn', 'Throne order at the table, one purchase per turn, until everyone passes.', (g) => on(g, 'gold')],
    ['A6', 'Clean up', 'all', 'Everyone at once.']
  ]),
  ...P('End of round', 'E', [
    ['E1', 'Objectives', 'all', 'Everyone at once.', (g) => on(g, 'objectives') || withExtra(g, 'objective').length > 0],
    ['E2', 'Victory check', 'all', 'The app checks what it knows; the table confirms the rest.']
  ])
];
function whispers(g) { return on(g, 'council') && on(g, 'intrigue'); }

// Steps that only happen in some rounds: skip(game) is true when the step is left out.
// The council swap needs a Westeros phase without a bid on the influence tracks (EPIC p. 8; reducer sets trackBid).
STEPS.find((s) => s.id === 'W7').skip = (g) => Boolean(g && g.westeros && g.westeros.trackBid);
const skipped = (s, game) => Boolean(game && s.skip && s.skip(game));
const inGame = (s, game) => !s.inPlay || s.inPlay(game);

// Retired steps and where a game parked on them continues: "Reveal the cards" moved into the Deck steps;
// "Change levels and marriages" left the round of the first table (DL is its return for tables that want it).
const RETIRED = { W2: 'W3', D4: 'D5' };
export const canonicalStep = (id) => RETIRED[id] || id;

export const STEP_IDS = STEPS.map((s) => s.id);
const BY_ID = Object.fromEntries(STEPS.map((s) => [s.id, s]));

// The steps of a game (without one: of the first table), each with its label and place in the phase.
const say = (x, game) => (typeof x === 'function' ? x(game) : x);
// Both follow from the line-up alone, so the list is kept per line-up: the Log asks for every one of its rows.
const KNOWN = new WeakMap();
export function stepsOf(game) {
  const setup = setupOf(game);
  if (!KNOWN.has(setup)) KNOWN.set(setup, listSteps(game));
  return KNOWN.get(setup);
}
function listSteps(game) {
  const list = STEPS.filter((s) => inGame(s, game));
  return list.map((s) => {
    const phase = list.filter((x) => x.short === s.short);
    const n = phase.indexOf(s) + 1;
    return { ...s, title: say(s.title, game), modeText: say(s.modeText, game), n, total: phase.length, label: `${s.short === 'E' ? 'End' : s.phase} ${n}` };
  });
}
// One step as this game shows it. A step the game does not have (an old Log line) keeps its phase as its label.
export function stepById(id, game) {
  const s = BY_ID[canonicalStep(id)];
  if (!s) return undefined;
  return stepsOf(game).find((x) => x.id === s.id)
    || { ...s, title: say(s.title, game), modeText: say(s.modeText, game), n: 1, total: 1, label: s.short === 'E' ? 'End' : s.phase };
}

// Round 1 has no Westeros and no Diplomacy phase (EPIC p. 6, 8; base game p. 6). `live` leaves out the steps this
// round skips; another round's cards are not known here, so its steps are listed without that.
const inRound = (s, round, game, live) => inGame(s, game) && !(round === 1 && (s.short === 'W' || s.short === 'D')) && !(live && skipped(s, game));
const idsOf = (round, game, live) => STEP_IDS.filter((x) => inRound(BY_ID[x], round, game, live));

// The first step of a round: "at the start of a round" happens here.
export const firstStepId = (round, game) => idsOf(round, game)[0];
export const lastStepId = (round, game) => idsOf(round, game).at(-1);

export function nextStepId(id, round, game) {
  const i = STEP_IDS.indexOf(canonicalStep(id));
  const next = idsOf(round, game, true).find((x) => STEP_IDS.indexOf(x) > i);
  return next ? { id: next, newRound: false } : { id: firstStepId(round + 1, game), newRound: true };
}

export function prevStepId(id, round, game) {
  const i = STEP_IDS.indexOf(canonicalStep(id));
  return idsOf(round, game, true).filter((x) => STEP_IDS.indexOf(x) < i).at(-1) || null;
}

// "Step n of N" within the phase, counting only the steps this round shows.
export function position(step, game) {
  const shown = stepsOf(game).filter((s) => s.short === step.short && !skipped(s, game));
  const i = shown.findIndex((s) => s.id === step.id);
  return i < 0 ? { n: step.n, total: step.total } : { n: i + 1, total: shown.length };
}

// Neighbours for the faded chips: two before, two after, each { ...step, round }; null before round 1 and after the last.
export function neighbours(id, round, game) {
  const here = canonicalStep(id);
  // a skipped step stays in the ring while the table stands on it (reached with a tap on its chip earlier)
  const ring = STEP_IDS.filter((x) => (x === here && inRound(BY_ID[x], round, game)) || inRound(BY_ID[x], round, game, true));
  const i = Math.max(0, ring.indexOf(here));
  const at = (k) => {
    const [ids, n, r] = i + k < 0 ? [idsOf(round - 1, game), i + k, round - 1] : i + k >= ring.length ? [idsOf(round + 1, game), i + k - ring.length, round + 1] : [ring, i + k, round];
    return r < 1 || r > roundsOf(game) || !ids.at(n) ? null : { ...stepById(ids.at(n), game), round: r };
  };
  return { before: [at(-2), at(-1)], after: [at(1), at(2)] };
}
