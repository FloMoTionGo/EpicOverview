// Every screen at every step, for all presets and counts, with single rules switched off, and for random line-ups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame } from '../web/js/core/model.js';
import { reduce } from '../web/js/core/reducer.js';
import { HOUSE_IDS } from '../web/js/core/data.js';
import { PRESETS, MODULES, makeSetup, setCount, toggleHouse, toggleModule, toggleVassal, toggleExtra, extrasFor, setupProblem, playersOf, roundsOf } from '../web/js/core/setup.js';
import { tabsOf } from '../web/js/ui/chrome.js';
import { renderRound } from '../web/js/views/round.js';
import { renderHouses } from '../web/js/views/houses.js';
import { renderRelations } from '../web/js/views/relations.js';
import { renderWesteros } from '../web/js/views/westeros.js';
import { renderLoans, renderMarket, renderLog, renderChoose } from '../web/js/views/other.js';
import { renderGlossary } from '../web/js/views/glossary.js';
import { clean } from './clean.mjs';

const cards = JSON.parse(readFileSync(new URL('../web/data/westeros.json', import.meta.url), 'utf8')).cards;
const cardById = Object.fromEntries(cards.map((c) => [c.id, c]));
const TAB = { round: renderRound, houses: renderHouses, relations: renderRelations, westeros: renderWesteros, loans: renderLoans, market: renderMarket, log: renderLog, glossary: renderGlossary };
const DECK = { W3: 1, W4: 2, W5: 3, W6: 4, WT: 5 };

// Plays rounds with the reducer; the Round tab at every step, face down and face up, the other tabs once per phase.
function play(setup, name, rounds, seed) {
  let g = newGame({ cards, seed, setup });
  const log = [];
  const act = (a, house = playersOf(g)[0]) => {
    const r = reduce(g, a, { cards, house });
    g = r.game;
    log.push({ ...r.entry, id: log.length + 1, version: log.length + 1, house, action: a });
  };
  act({ type: 'game/start' });
  let k = 0, phase = '';
  const show = (all) => {
    const house = playersOf(g)[k++ % playersOf(g).length];
    const ctx = { game: g, log, house, ui: {}, cards, cardById, narrow: k % 2 === 0 };
    const where = `${name}, round ${g.round}, ${g.step}`;
    clean(renderRound(ctx), where);
    if (all) for (const [id] of tabsOf(g)) clean(TAB[id](ctx), `${id}: ${where}`);
  };
  clean(renderChoose({ game: g, log, house: null, ui: {}, cards, cardById, narrow: false }), name);
  for (const v of g.setup.vassals) act({ type: 'vassal/command', vassal: v, house: playersOf(g)[0] });
  while (g.round <= rounds) {
    show(g.step[0] !== phase);
    phase = g.step[0];
    if (DECK[g.step]) { act({ type: 'westeros/reveal', deck: DECK[g.step] }); show(false); }
    if (g.round === rounds && g.step === 'E2') break;
    act({ type: 'step/next' });
  }
  assert.equal(g.round, rounds, name);
  return g;
}

test('all presets at all player counts, rounds 1 to 3', () => {
  for (const p of PRESETS) for (let n = p.min; n <= p.max; n++) play(setCount(makeSetup(p.id), n), `${p.id} with ${n}`, 3, n);
});

test('the round 7 card swap and the last round, once per preset', () => {
  for (const p of PRESETS) {
    const setup = setCount(makeSetup(p.id), Math.min(6, p.max));
    const g = play(setup, p.id, roundsOf({ setup }), 5);
    assert.throws(() => reduce(g, { type: 'step/next' }, { cards }), /last round/);
  }
});

test('each rule switched off alone, and each switched on alone', () => {
  for (const m of MODULES) {
    play(toggleModule(makeSetup('epic'), m.id), `epic without ${m.id}`, 2, 3);
    play(toggleModule(setCount(makeSetup('mod'), 5), m.id), `Mother of Dragons with ${m.id}`, 2, 4);
  }
});

test('random line-ups', () => {
  let x = 20261231;
  const any = (list) => { x = (x * 1103515245 + 12345) % 2147483648; return list[Math.floor((x / 2147483648) * list.length)]; };
  for (let i = 0; i < 40; i++) {
    const p = any(PRESETS);
    let s = setCount(makeSetup(p.id), any(Array.from({ length: p.max - p.min + 1 }, (_, k) => p.min + k)));
    for (let k = 0; k < 12; k++) {
      const what = any(['house', 'module', 'vassal', 'extra', 'extra']), h = any(s.houses), has = h && extrasFor(h);
      const next = what === 'house' ? toggleHouse(s, any(p.only ? p.suggest : HOUSE_IDS)) : what === 'module' ? toggleModule(s, any(MODULES).id)
        : what === 'vassal' ? toggleVassal(s, any(HOUSE_IDS))
        : has.abilities.length && k % 2 ? toggleExtra(s, h, 'abilities', any(has.abilities).id) : has.kinds.length ? toggleExtra(s, h, any(has.kinds)[0]) : s;
      if (!setupProblem(next)) s = next;
    }
    play(s, `line-up ${i} (${p.id}: ${s.houses.join(' ')} | ${s.vassals.join(' ')} | ${Object.keys(s.modules).join(' ')})`, 2, i + 1);
  }
});
