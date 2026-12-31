// Line-ups: presets, player counts, houses, vassals, modules and extras.  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame, exampleGame, upgradeGame } from '../web/js/core/model.js';
import { reduce } from '../web/js/core/reducer.js';
import { HOUSE_IDS, LOAN_CARDS } from '../web/js/core/data.js';
import { rivalOf, STANDS_FOR } from '../web/js/core/houses.js';
import { PRESETS, MODULES, makeSetup, setCount, toggleHouse, toggleVassal, toggleModule, toggleExtra, setAllExtras, vassalOptions, setupProblem, legacySetup,
  startOrder, startHolders, abilitiesIn, hasExtra, presetOf, playersOf } from '../web/js/core/setup.js';
import { stepsOf, firstStepId } from '../web/js/core/steps.js';
import { victory, breakCost, forcedMarriage, diplomaticBonus, abilitiesAt, commander } from '../web/js/core/rules.js';
import { renderNewGame, newDraft, changeDraft, pagesOf } from '../web/js/views/newgame.js';
import { renderRound } from '../web/js/views/round.js';
import { renderGather } from '../web/js/views/gather.js';
import { clean } from './clean.mjs';

const cards = JSON.parse(readFileSync(new URL('../web/data/westeros.json', import.meta.url), 'utf8')).cards;
const cardById = Object.fromEntries(cards.map((c) => [c.id, c]));
const ctx = { cards, house: 'greyjoy' };
const run = (g, ...actions) => actions.reduce((acc, a) => reduce(acc, a, ctx).game, g);
const refuse = (g, a, why) => assert.throws(() => reduce(g, a, ctx), why);
const game = (setup, extra = {}) => ({ ...newGame({ cards, setup }), phase: 'playing', ...extra });

test('every preset at every player count is a line-up that can be played', () => {
  for (const p of PRESETS) {
    for (let n = p.min; n <= p.max; n++) {
      const s = setCount(makeSetup(p.id), n);
      assert.equal(setupProblem(s), '', `${p.id} with ${n}`);
      assert.equal(s.houses.length, n, `${p.id} with ${n}`);
      assert.deepEqual(Object.keys(s.extras).sort(), s.houses.slice().sort());
      for (const track of ['throne', 'blade', 'raven']) assert.deepEqual(startOrder(s, track).slice().sort(), [...s.houses, ...s.vassals].sort(), `${p.id} ${n} ${track}`);
    }
    // up and down again
    const s = [p.min, p.max, p.min, p.max].reduce(setCount, makeSetup(p.id));
    assert.equal(s.houses.length, p.max);
  }
});

test('the house lists of the presets', () => {
  assert.deepEqual(makeSetup('table').houses.slice().sort(), ['arryn', 'bolton', 'greyjoy', 'lannister', 'martell', 'red', 'tully', 'tyrell', 'white']);
  assert.deepEqual(makeSetup('epic').houses.slice().sort(), ['arryn', 'baratheon', 'greyjoy', 'lannister', 'martell', 'stark', 'targaryen', 'tully', 'tyrell']);
  assert.deepEqual(setCount(makeSetup('base'), 3).houses.slice().sort(), ['baratheon', 'lannister', 'stark']);
  assert.ok(!setCount(makeSetup('mod'), 3).houses.includes('targaryen'), 'no Targaryen with 3 players');
  const six = setCount(makeSetup('epic'), 6);
  assert.deepEqual(six.vassals.slice().sort(), ['arryn', 'tully'], 'unplayed EPIC houses are vassals, Targaryen is not');
  assert.deepEqual(setCount(makeSetup('base'), 4).vassals, []);
  assert.deepEqual(setCount(makeSetup('table'), 5).vassals, [], 'the first table is asked');
});

test('houses that share a place on the board swap; the table has a limit', () => {
  let s = toggleHouse(makeSetup('table'), 'stark');
  assert.ok(s.houses.includes('stark') && !s.houses.includes('bolton'));
  assert.equal(s.houses.length, 9);
  s = toggleHouse(toggleHouse(s, 'baratheon'), 'targaryen');
  for (const h of Object.keys(STANDS_FOR)) assert.ok(!s.houses.includes(h), h);
  for (const h of HOUSE_IDS) if (rivalOf(h)) assert.equal(rivalOf(rivalOf(h)), h);
  assert.equal(setupProblem(s), '');
  assert.match(setupProblem({ ...s, houses: [...s.houses.slice(1), 'bolton'], extras: { ...s.extras } }), /same place on the board/);
  const two = setCount(makeSetup('epic'), 2);
  assert.match(setupProblem(toggleHouse(two, two.houses[0])), /at least 2/);
});

test('vassals: only free houses, never Targaryen, and a house someone took out stays out', () => {
  let s = setCount(makeSetup('epic'), 4);
  assert.ok(!vassalOptions(s).some((h) => ['targaryen', 'red'].includes(h) || s.houses.includes(h)));
  s = toggleVassal(s, 'tully');
  assert.ok(!s.vassals.includes('tully'));
  s = toggleHouse(s, 'tyrell');
  assert.ok(!s.vassals.includes('tully') && !s.vassals.includes('tyrell'));
  assert.equal(setupProblem(s), '');
});

test('modules: on brings what it needs, off takes along what needs it', () => {
  let s = makeSetup('mod');
  s = toggleModule(s, 'loans');
  assert.ok(s.modules.gold && s.modules.loans);
  s = toggleModule(s, 'gold');
  assert.deepEqual(s.modules, {});
  for (const p of PRESETS) for (const m of MODULES) assert.equal(setupProblem(toggleModule(makeSetup(p.id), m.id)), '', `${p.id} ${m.id}`);
});

test('extras: all, some or none, per house', () => {
  let s = setAllExtras(makeSetup('epic'), 'greyjoy', false);
  let g = game(s);
  assert.deepEqual(abilitiesIn(g, 'greyjoy'), []);
  for (const k of ['cards', 'tactic', 'objective', 'dowry']) assert.equal(hasExtra(g, 'greyjoy', k), false, k);
  assert.ok(!('greyjoy' in g.dowries) && 'tully' in g.dowries);
  const all = setAllExtras(s, 'greyjoy', true);
  const one = abilitiesIn(game(all), 'greyjoy')[0].id;
  s = toggleExtra(all, 'greyjoy', 'abilities', one);
  g = game(s);
  assert.ok(!abilitiesIn(g, 'greyjoy').some((a) => a.id === one) && abilitiesIn(g, 'greyjoy').length > 0);
  assert.equal(hasExtra(g, 'greyjoy', 'dowry'), true);
  // without the rules it needs an extra is out of play, whatever the switch says
  assert.equal(hasExtra(game(toggleModule(all, 'marriage')), 'greyjoy', 'dowry'), false);
});

test('starting places: Mother of Dragons vassals go last, no vassal is ever first', () => {
  for (const p of PRESETS) for (let n = p.min; n <= p.max; n++) {
    const s = setCount(makeSetup(p.id), n);
    for (const t of ['throne', 'blade', 'raven']) assert.ok(!s.vassals.includes(startOrder(s, t)[0]), `${p.id} ${n} ${t}`);
  }
  assert.deepEqual(startHolders(makeSetup('base')), { throne: 'baratheon', blade: 'greyjoy', raven: 'lannister' });
  assert.deepEqual(startHolders(makeSetup('table')), { throne: null, blade: null, raven: null }, 'a table with fan houses sets them itself');
});

test('a game from before line-ups is the first table with its 24 steps', () => {
  const g = newGame({ cards }); delete g.setup; delete g.used; delete g.commanders; delete g.broke;
  upgradeGame(g, cards);
  assert.deepEqual(g.setup, legacySetup());
  assert.equal(stepsOf(g).length, 24);
  assert.equal(stepsOf(undefined).length, 24);
});

test('steps follow the rules in play', () => {
  const ids = (s) => stepsOf(game(s)).map((x) => x.id);
  assert.deepEqual(ids(makeSetup('base')), ['WC', 'P2', 'P3', 'P5', 'A1', 'A2', 'A3', 'A6', 'E2']);
  const mod = ids(setCount(makeSetup('mod'), 5));
  assert.ok(mod.includes('P0') && !mod.includes('A4'));
  const epic = ids(makeSetup('epic'));
  for (const id of ['WT', 'DL', 'D6', 'E1']) assert.ok(epic.includes(id), id);
  assert.ok(!epic.includes('P0') && !epic.includes('WC'));
  assert.equal(firstStepId(1, game(setCount(makeSetup('mod'), 5))), 'P0');
  assert.equal(firstStepId(2, game(makeSetup('base'))), 'WC');
});

test('changing the line-up while gathering: a fresh game, joined devices of its houses stay', () => {
  let g = newGame({ cards });
  g = run(g, { type: 'gather/join', device: 'a', house: 'tyrell' }, { type: 'gather/join', device: 'b', house: 'bolton' });
  const setup = toggleHouse(g.setup, 'stark');
  g = run(g, { type: 'game/setup', setup });
  assert.deepEqual(g.joined, { a: 'tyrell' });
  assert.ok(g.houses.stark && !g.houses.bolton);
  refuse(g, { type: 'game/setup', setup: { ...setup, houses: ['stark'] } }, /at least 2/);
  refuse(g, { type: 'gather/join', device: 'c', house: 'bolton' }, /does not play/);
  g = run(g, { type: 'game/start' });
  refuse(g, { type: 'game/setup', setup }, /already started/);
});

test('vassals in the game: castles and a commander, nothing else', () => {
  let g = game(setCount(makeSetup('epic'), 6));
  assert.deepEqual(g.setup.vassals.slice().sort(), ['arryn', 'tully']);
  g = run(g, { type: 'house/adjust', house: 'tully', field: 'castles', delta: 1 }, { type: 'vassal/command', vassal: 'tully', house: 'stark' });
  assert.equal(g.houses.tully.castles, 2);
  assert.equal(commander(g, 'tully'), 'stark');
  refuse(g, { type: 'house/adjust', house: 'tully', field: 'vp', delta: 1 }, /does not play/);
  refuse(g, { type: 'relation/raise', a: 'tully', b: 'stark' }, /does not play/);
  refuse(g, { type: 'vassal/command', vassal: 'stark', house: 'tyrell' }, /not a vassal/);
  assert.ok(!victory({ ...g, houses: { ...g.houses, tully: { ...g.houses.tully, castles: 9 } } }).winners.length, 'a vassal never wins');
});

test('house abilities: once per game, free breaks, forced marriages, Loyalty', () => {
  let g = game(makeSetup('epic'));
  assert.equal(g.houses.targaryen.vp, 1);
  refuse(g, { type: 'objective/score', house: 'targaryen', vp: 1 }, /Loyalty tokens/);
  // Frey: no price once, not for a Dynasty
  g = run(g, { type: 'relation/raise', a: 'tully', b: 'martell' });
  assert.equal(breakCost(g, 'tully', 'martell').cost, 3);
  g = run(g, { type: 'relation/break', a: 'tully', b: 'martell', breaker: 'tully', free: 'frey' });
  assert.equal(g.used['tully.frey'], 1);
  g = run({ ...g, round: 2 }, { type: 'relation/raise', a: 'tully', b: 'martell' });
  refuse(g, { type: 'relation/break', a: 'tully', b: 'martell', breaker: 'tully', free: 'frey' }, /no free break/);
  // Vengeance: Tully broke before, so Martell pays nothing
  assert.deepEqual(breakCost(g, 'martell', 'tully'), { cost: 0, why: 'Vengeance' });
  // Loyalty: 3 for the Alliance and 1 more, for Stark and its ally
  g = run(g, { type: 'relation/raise', a: 'stark', b: 'tyrell' });
  g = run({ ...g, round: 3 }, { type: 'relation/raise', a: 'stark', b: 'tyrell' });
  assert.equal(diplomaticBonus(g, 'stark'), 4);
  assert.equal(diplomaticBonus(g, 'tyrell'), 4);
  // Forced Marriage needs a Truce
  assert.equal(forcedMarriage(g, 'arryn', 'greyjoy'), null);
  g = run(g, { type: 'relation/raise', a: 'arryn', b: 'greyjoy' });
  assert.equal(forcedMarriage(g, 'arryn', 'greyjoy'), 'forced');
  g = run(g, { type: 'marriage/set', proposer: 'arryn', other: 'greyjoy', forced: 'forced' });
  assert.equal(g.used['arryn.forced'], 3);
  const once = abilitiesIn(g, 'stark').find((a) => a.once);
  g = run(g, { type: 'ability/use', house: 'stark', ability: once.id });
  refuse(g, { type: 'ability/use', house: 'stark', ability: once.id }, /already used/);
  refuse(g, { type: 'ability/use', house: 'lannister', ability: 'nonsense' }, /no such ability/);
  // every ability shows up somewhere in the round
  const seen = new Set();
  for (const round of [1, 3]) for (const s of stepsOf(g)) for (const x of abilitiesAt({ ...g, round, step: s.id }, s.id)) seen.add(`${x.house}.${x.ability.id}`);
  for (const h of playersOf(g)) for (const a of abilitiesIn(g, h)) assert.ok(seen.has(`${h}.${a.id}`), `${h}.${a.id} has no step`);
});

test('winning: castles only without the EPIC ways to win; Targaryen by Victory Points', () => {
  const g = game(makeSetup('mod'));
  const at = (h, x) => victory({ ...g, houses: { ...g.houses, [h]: { ...g.houses[h], ...x } } }).winners.map((w) => w.house);
  assert.deepEqual(at('stark', { castles: 7 }), ['stark']);
  assert.deepEqual(at('stark', { vp: 7 }), []);
  assert.deepEqual(at('targaryen', { castles: 7 }), []);
  assert.deepEqual(at('targaryen', { vp: 7 }), ['targaryen']);
  assert.equal(victory({ ...g, round: 10 }).lastRound, true);
});

test('Red loans: the house picks the card; a card someone holds is gone; paid back it returns', () => {
  let g = { ...exampleGame({ cards }), step: 'D6' };                 // Greyjoy holds red-1, White Targaryen red-4
  g = run(g, { type: 'loan/take', house: 'tully', kind: 'red', id: 'red-3' });
  assert.equal(g.loans.held['red-3'], 'tully');
  assert.equal(g.records.D6.tully, 'red');
  refuse(g, { type: 'loan/take', house: 'arryn', kind: 'red', id: 'red-3' }, /Tully already holds/);
  refuse(g, { type: 'loan/take', house: 'arryn', kind: 'red', id: 'gold-3' }, /no such loan/);
  refuse(g, { type: 'loan/take', house: 'arryn', kind: 'gold', id: 'red-5' }, /no such loan/);
  // drawn at random: one of the two that are left
  assert.ok(['red-2', 'red-5'].includes(Object.keys(run(g, { type: 'loan/take', house: 'arryn', kind: 'red' }).loans.held).find((id) => !(id in g.loans.held))));
  g = run(g, { type: 'loan/payback', house: 'tully', id: 'red-3' }, { type: 'loan/take', house: 'arryn', kind: 'red', id: 'red-3' });
  assert.equal(g.loans.held['red-3'], 'arryn');
  // the screen: five cards, the held ones can't be tapped
  const view = (ui, house = 'tyrell', narrow = false) => clean(renderRound({ game: g, log: [], house, ui, cards, cardById, narrow }), 'D6');
  assert.match(view({}), /data-act="ui\/set" data-p="\{&quot;redLoans&quot;:true\}"/);
  assert.doesNotMatch(view({}), /k-redloans/);
  for (const narrow of [false, true]) {
    const html = view({ redLoans: true }, 'tyrell', narrow);
    const tiles = [...html.matchAll(/<button[^>]*&quot;kind&quot;:&quot;red&quot;,&quot;id&quot;:&quot;(red-\d)&quot;[^>]*>/g)];
    assert.deepEqual(tiles.map((m) => m[1]), LOAN_CARDS.filter((l) => l.kind === 'red').map((l) => l.id));
    assert.deepEqual(tiles.filter((m) => m[0].includes('aria-disabled')).map((m) => m[1]), ['red-1', 'red-3', 'red-4']);
    assert.match(html, /held by Greyjoy/);
    assert.match(html, /Draw one at random/);
  }
  // a house with several loans can pay back each Red one
  g = run(g, { type: 'loan/take', house: 'greyjoy', kind: 'red', id: 'red-2' }, { type: 'loan/take', house: 'greyjoy', kind: 'gold' });
  assert.equal((view({}, 'greyjoy').match(/loan\/payback/g) || []).length, 3);
});

test('the new-game screens render for every preset, page and count, and change the draft', () => {
  const base = { ui: {}, cards, cardById, house: 'tyrell', device: 'd', joinUrl: 'http://x/' };
  for (const p of PRESETS) for (const n of [p.min, p.max]) {
    let d = changeDraft(changeDraft(newDraft(null, true), 'preset', { preset: p.id }), 'count', { n });
    assert.equal(d.setup.houses.length, n);
    for (const [page] of pagesOf(d.setup)) for (const narrow of [false, true]) {
      d = changeDraft(d, 'page', { page });
      clean(renderNewGame({ ...base, narrow, ui: { draft: d } }), `${p.id} ${n} ${page}`);
      for (const h of page === 'extras' ? d.setup.houses : []) clean(renderNewGame({ ...base, narrow, ui: { draft: { ...d, open: h } } }), `${p.id} ${h}`);
    }
    const g = newGame({ cards, setup: d.setup });
    for (const narrow of [false, true]) assert.match(clean(renderGather({ ...base, narrow, game: g }), 'gather'), new RegExp(`0 of ${n} houses have joined`));
  }
  const bad = changeDraft(changeDraft(newDraft(null, true), 'count', { n: 2 }), 'house', { house: 'tyrell' });
  assert.match(renderNewGame({ ...base, narrow: false, ui: { draft: bad } }), /data-act="setup\/save"[^>]*aria-disabled="true"/);
  assert.equal(presetOf('nonsense').id, 'table');
});
