// Undo of any Log entry (web/js/core/undo.js):  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame } from '../web/js/core/model.js';
import { legacySetup } from '../web/js/core/setup.js';
import { reduce, RuleError } from '../web/js/core/reducer.js';
import { planUndo, undoable, lastOwn, baseVersion, isMove } from '../web/js/core/undo.js';
import { logAt } from '../web/js/core/replay.js';
import { STOCK, ROLES, LOAN_CARDS } from '../web/js/core/data.js';
import { STEP_IDS } from '../web/js/core/steps.js';
import { renderLog } from '../web/js/views/other.js';

const HOUSES = legacySetup().houses;
const cards = JSON.parse(readFileSync(new URL('../web/data/westeros.json', import.meta.url), 'utf8')).cards;

// A table the way server.py keeps it: the game, the Log and one frame per version.
class Table {
  constructor(seed = 7) {
    this.version = 1;
    this.game = newGame({ cards, seed });
    const e = { id: 1, version: 1, summary: 'New game', kind: 'game', undone: false };
    this.log = [e];
    this.frames = [{ v: 1, e, g: this.game }];
    this.do({ type: 'game/start' });
  }
  commit(game, entry) {
    this.version += 1;
    const e = { id: this.log.length + 1, version: this.version, undone: false, ...entry };
    this.game = game;
    this.log = this.log.concat([e]);
    this.frames.push({ v: this.version, e, g: game });
    return e;
  }
  do(action, house = 'greyjoy') {
    const r = reduce(this.game, action, { cards, house });
    return this.commit(r.game, { ...r.entry, house, action });
  }
  plan(id) { return planUndo({ log: this.log, frames: this.frames.slice(baseVersion(this.log, id) - 1), game: this.game, id, cards }); }
  undo(entry) {
    const p = this.plan(entry.id);
    const ids = [entry.id, ...p.also.map((e) => e.id)];
    this.log = this.log.map((e) => (ids.includes(e.id) ? { ...e, undone: true, undoneVersion: this.version + 1 } : e));
    this.commit(p.game, { summary: `Undone: ${entry.summary}`, kind: 'undo', undoes: ids });
    return p;
  }
  // undo that must not need anything else
  alone(entry) { const p = this.undo(entry); assert.deepEqual(p.also.map((e) => e.summary), []); return this.game; }
}
const bare = (g) => ({ ...g, seed: 0, nextId: 0 });
const castles = (h, delta = 1) => ({ type: 'house/adjust', house: h, field: 'castles', delta });
const take = (item, house) => ({ type: 'stock/take', item, house, step: 'A5' });

test('the newest action goes back to exactly the game before it', () => {
  const t = new Table();
  t.do(castles('greyjoy'));
  const before = t.game;
  for (const a of [castles('tully'), { type: 'loan/take', kind: 'red', house: 'tully' }, take('port', 'arryn'),
    { type: 'council/assign', role: 'hand', house: 'bolton' }, { type: 'win/confirm', house: 'red', reason: 'x' }]) {
    t.alone(t.do(a));
    assert.deepEqual(bare(t.game), bare(before), a.type);
  }
});

test('an older action goes alone when nothing depends on it; counters keep the later changes', () => {
  const t = new Table();
  const a = t.do(castles('tully'), 'tully');
  t.do(castles('tully'), 'tully');
  t.do({ type: 'step/next' });
  t.do({ type: 'council/assign', role: 'coin', house: 'martell' });
  const g = t.alone(a);
  assert.equal(g.houses.tully.castles, 2);                         // 1, +1 (undone), +1
  assert.equal(g.council.coin, 'martell');
  assert.equal(g.step, 'P2');
});

test('the last Port: taken back only together with the purchase that needed it', () => {
  const t = new Table();
  for (const h of ['arryn', 'tully', 'red']) t.do(take('port', h), h);
  const back = t.do({ type: 'stock/return', item: 'port' }, 'red');
  const bought = t.do(take('port', 'greyjoy'), 'greyjoy');
  const p = t.undo(back);
  assert.deepEqual(p.also.map((e) => e.id), [bought.id]);
  assert.deepEqual(t.game.stock.port, { left: 0, by: ['arryn', 'tully', 'red'] });
});

test('two purchases of the same thing are independent', () => {
  const t = new Table();
  const a = t.do(take('port', 'arryn'), 'arryn');
  t.do(take('port', 'tully'), 'tully');
  assert.deepEqual(t.alone(a).stock.port, { left: 2, by: ['tully'] });
  assert.deepEqual(t.game.records.A5, { tully: 'bought' });
});

test('a double-tapped purchase: the first or the second can go, the other stays', () => {
  for (const which of [0, 1]) {
    const t = new Table();
    const two = [t.do(take('knights', 'red'), 'red'), t.do(take('knights', 'red'), 'red')];
    const g = t.alone(two[which]);
    assert.deepEqual([g.stock.knights.left, g.stock.knights.by, g.records.A5.red], [5, ['red'], 'bought']);
  }
});

test('levels build on each other, and a break names the level it broke', () => {
  const t = new Table();
  const pair = { a: 'arryn', b: 'tully' };
  const truce = t.do({ type: 'relation/raise', ...pair });
  while (t.game.round < 2) t.do({ type: 'step/next' });
  const alliance = t.do({ type: 'relation/raise', ...pair });
  while (t.game.round < 3) t.do({ type: 'step/next' });
  const broke = t.do({ type: 'relation/break', ...pair, breaker: 'arryn' });
  assert.deepEqual(t.plan(truce.id).also.map((e) => e.id), [alliance.id, broke.id]);
  assert.deepEqual(t.plan(alliance.id).also.map((e) => e.id), [broke.id]);
  assert.deepEqual(t.alone(broke).relations, { 'arryn|tully': 2 });
});

test('Next, Previous and step taps are not in the Log and not undone; Undo reaches past them', () => {
  const t = new Table();
  const a = t.do(castles('tully'));
  const moves = [{ type: 'step/next' }, { type: 'step/next' }, { type: 'step/prev' }, { type: 'step/goto', step: 'A5' }].map((x) => t.do(x));
  assert.ok(moves.every(isMove));
  assert.deepEqual([...undoable(t.log)], [a.id]);
  assert.equal(lastOwn(t.log, 'greyjoy').id, a.id);
  assert.throws(() => t.plan(moves[0].id), RuleError);
  const html = renderLog({ game: t.game, log: t.log, house: 'greyjoy', ui: {} });
  assert.match(html, /Tully castles/);
  assert.match(html, />3 changes shown</);                         // new game, start, castles
  assert.doesNotMatch(html, /Next step|Back to |Went to /);
  assert.equal(t.alone(a).step, 'A5');                             // the table stays where it is
});

test('Previous goes back over the start of a round, and Next comes back, without losing anything', () => {
  const t = new Table();
  const next = () => t.do({ type: 'step/next', from: t.game.step });
  const prev = () => t.do({ type: 'step/prev', from: t.game.step });
  const round = (g) => ({ councilUsed: g.councilUsed, records: g.records, bannedOrder: g.bannedOrder, revealed: g.westeros.revealed, shown: g.westeros.shown, step: g.step, round: g.round });
  t.do({ type: 'step/goto', step: 'E2' });
  for (const r of [2, 3]) {
    assert.match(next().summary, new RegExp(`^Round ${r} starts: Westeros 1`));
    t.do({ type: 'westeros/reveal' }); t.do({ type: 'westeros/reveal' });
    t.do({ type: 'council/use', role: 'coin' });
    t.do({ type: 'record/set', step: 'E1', house: 'tully', value: `round ${r}` });
    t.do({ type: 'step/goto', step: r === 2 ? 'E2' : 'W1' });
  }
  const three = t.game;
  const back = prev();
  assert.deepEqual([back.kind, back.summary], ['move', 'Back to round 2, End 2, Victory check.']);
  assert.deepEqual([t.game.round, t.game.step, t.game.records.E1.tully, t.game.councilUsed, t.game.westeros.shown], [2, 'E2', 'round 2', { coin: true }, 2]);
  while (t.game.round > 1 || t.game.step !== 'P1') prev();         // all the way to the start
  assert.throws(() => prev(), /first step of the game/);
  while (t.game.round < 3) assert.equal(next().kind, 'move');      // and forward again: no second Log line per round
  assert.deepEqual(round(t.game), round(three));
  assert.deepEqual(t.game.westeros.decks, three.westeros.decks);
  assert.equal(t.log.filter((e) => /^Round/.test(e.summary)).length, 2);
  assert.throws(() => t.plan(t.log.find((e) => /^Round 3/.test(e.summary)).id), RuleError);
});

test('the faded steps lead to the round next door, not to the other end of this one', () => {
  const t = new Table();
  t.do({ type: 'step/goto', step: 'E2' });
  assert.equal(t.do({ type: 'step/goto', step: 'W3', round: 2 }).summary.slice(0, 15), 'Round 2 starts:');
  t.do({ type: 'step/goto', step: 'E1', round: 1 });
  assert.deepEqual([t.game.round, t.game.step], [1, 'E1']);
  assert.throws(() => t.do({ type: 'step/goto', step: 'E1', round: 3 }), RuleError);
  assert.throws(() => t.do({ type: 'step/goto', step: 'E1', round: 0 }), RuleError);
});

test('undoing Clash of Kings does not move the table, although its round skips a step', () => {
  for (let seed = 1; ; seed++) {
    const t = new Table(seed);
    t.do({ type: 'step/goto', step: 'E2' }); t.do({ type: 'step/next' });
    for (const deck of [1, 2]) t.do({ type: 'westeros/reveal', deck });
    const r3 = t.do({ type: 'westeros/reveal', deck: 3 });
    if (!t.game.westeros.trackBid) continue;
    t.do({ type: 'step/goto', step: 'W6' }); t.do({ type: 'step/next' });
    assert.equal(t.game.step, 'D1');
    t.do({ type: 'step/next' });
    assert.equal(t.alone(r3).step, 'D2');
    assert.equal(t.game.westeros.trackBid, false);
    break;
  }
});

test('Westeros cards: what was decided about a card goes with the card', () => {
  const t = new Table();
  t.do({ type: 'council/assign', role: 'laws', house: 'bolton' });
  while (t.game.step !== 'W3') t.do({ type: 'step/next' });
  const r1 = t.do({ type: 'westeros/reveal', deck: 1 });
  const law = t.do({ type: 'westeros/laws', deck: 1, choice: 'replace' }, 'bolton');
  const r2 = t.do({ type: 'westeros/reveal', deck: 2 });
  t.do(castles('tully'));
  assert.deepEqual(t.plan(r1.id).also.map((e) => e.id), [law.id, r2.id]);
  const p = t.plan(law.id);                                        // deck II can't be open while deck I is undecided
  assert.deepEqual(p.also.map((e) => e.id), [r2.id]);
  assert.equal(p.game.houses.tully.castles, 2);
});

test('the Undo button takes the newest standing action of the own house, whatever others did since', () => {
  const t = new Table();
  const a = t.do(castles('tully'), 'tully');
  const b = t.do(castles('arryn'), 'tully');                       // Tully's device taps for Arryn: Tully's action
  t.do(castles('red'), 'red');
  assert.equal(lastOwn(t.log, 'tully').id, b.id);
  t.undo(b);
  assert.equal(lastOwn(t.log, 'tully').id, a.id);
  t.undo(a);
  assert.equal(lastOwn(t.log, 'tully'), null);
  assert.equal(lastOwn(t.log, 'arryn'), null);
  assert.deepEqual(HOUSES.filter((h) => t.game.houses[h].castles !== 1), ['red']);
});

test('what stays: the start of the game, undos, and everything before an entry without an action', () => {
  const t = new Table();
  const a = t.do(castles('tully'));
  assert.deepEqual([...undoable(t.log)], [a.id]);
  assert.throws(() => t.plan(2), RuleError);                       // The game starts
  t.undo(a);
  assert.deepEqual([...undoable(t.log)], []);
  assert.throws(() => t.plan(a.id), /already undone/);
  assert.throws(() => t.plan(t.log.length), RuleError);            // the undo itself
  t.do(castles('red'));
  t.commit(t.game, { summary: 'Game imported', kind: 'import' });
  const last = t.do(castles('red'));
  assert.deepEqual([...undoable(t.log)], [last.id]);
  assert.equal(t.alone(last).houses.red.castles, 2);
});

test('a gap in the history, or a game that does not add up, is refused instead of guessed', () => {
  const t = new Table();
  const a = t.do(castles('tully'));
  t.do(castles('red'));
  const all = { log: t.log, game: t.game, id: a.id, cards };
  assert.throws(() => planUndo({ ...all, frames: t.frames.filter((f) => f.v !== a.version) }), /gap/);
  assert.throws(() => planUndo({ ...all, frames: t.frames, game: { ...t.game, round: 9 } }), /different app versions/);
});

test('two devices on the same step: the second Next or Previous is refused', () => {
  const g = new Table().game;
  const next = reduce(g, { type: 'step/next', from: 'P1' }, { cards }).game;
  assert.equal(next.step, 'P2');
  assert.throws(() => reduce(next, { type: 'step/next', from: 'P1' }, { cards }), /already at Planning 2/);
  assert.throws(() => reduce(next, { type: 'step/prev', from: 'P3' }, { cards }), RuleError);
  assert.equal(reduce(next, { type: 'step/prev', from: 'P2' }, { cards }).game.step, 'P1');
});

test('the replayed Log marks every entry an undo took back', () => {
  const t = new Table();
  t.do(castles('red', 1));
  const a = t.do(castles('tully'));
  const b = t.do(castles('tully', -1));
  t.do(castles('tully', -1));
  const c = t.log.at(-1);
  t.undo(a);
  const log = logAt(t.frames, t.frames.length - 1);
  assert.deepEqual(log.filter((e) => e.undone).map((e) => e.id), [a.id, c.id]);
  assert.ok(!log.find((e) => e.id === b.id).undone);
  assert.ok(!logAt(t.frames, t.frames.length - 2).some((e) => e.undone));
});

// Random games with random undos. After each: nothing left over from what was undone, and all counts add up.
test('random games: undos at any place keep the game sound', () => {
  let undone = 0, together = 0;
  for (let seed = 1; seed <= 25; seed++) {
    let x = seed * 7919;
    const rnd = (n) => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return (x >>> 8) % n; };
    const any = (list) => list[rnd(list.length)];
    const house = () => any(HOUSES);
    const t = new Table(seed);
    const make = () => any([
      () => ({ type: 'step/next' }), () => ({ type: 'step/next' }), () => ({ type: 'step/prev' }), () => ({ type: 'step/goto', step: any(STEP_IDS) }), () => ({ type: 'step/goto', step: any(STEP_IDS), round: t.game.round + any([-1, 1, 1]) }),
      () => ({ type: 'house/adjust', house: house(), field: any(['castles', 'vp', 'supply']), delta: any([1, 1, -1]) }),
      () => ({ type: 'council/assign', role: any(ROLES).id, house: any([...HOUSES, null]) }), () => ({ type: 'council/use', role: any(ROLES).id }),
      () => ({ type: 'track/assign', track: any(['throne', 'blade', 'raven']), house: house() }),
      () => ({ type: any(['relation/raise', 'relation/raise', 'relation/lower']), a: house(), b: house() }),
      () => { const a = house(); return { type: 'relation/break', a, b: house(), breaker: a }; },
      () => ({ type: 'marriage/set', proposer: house(), other: house() }), () => ({ type: 'ring/use', house: house() }),
      () => ({ type: 'hostage/add', holder: house(), owner: house() }),
      () => ({ type: 'hostage/release', id: any(t.game.hostages.concat({ id: 'h0' })).id }),
      () => ({ type: 'hostage/execute', id: any(t.game.hostages.concat({ id: 'h0' })).id, result: 'executed' }),
      () => ({ type: 'loan/take', kind: any(['gold', 'red']), house: house() }),
      () => { const [id, h] = any(Object.entries(t.game.loans.held).concat([['gold-1', 'red']])); return { type: any(['loan/payback', 'loan/interest']), id, loan: id, house: h, choice: 'gold' }; },
      () => take(any(STOCK).id, house()), () => ({ type: 'stock/return', item: any(STOCK).id }),
      () => ({ type: 'westeros/reveal' }), () => ({ type: 'westeros/reveal' }), () => ({ type: 'westeros/laws', deck: t.game.westeros.shown, choice: any(['keep', 'replace']) }),
      () => ({ type: 'westeros/shuffle', deck: 1 + rnd(4), which: any(['draw', 'discards']) }), () => ({ type: 'westeros/deck4', result: any(['won', 'lost']) }),
      () => ({ type: 'westeros/peek', house: house(), kind: any(['raven', 'maester']), decks: [1, 4] }), () => ({ type: 'westeros/raven', choice: any(['keep', 'bottom']) }),
      () => ({ type: 'record/set', step: t.game.step, house: house(), value: 'passed' }), () => ({ type: 'objective/score', house: house(), vp: rnd(4) })
    ])();
    for (let n = 0; n < 160; n++) {
      const a = make();
      try { t.do(a, house()); } catch (e) { if (!(e instanceof RuleError)) throw e; }
      if (n % 8 !== 7) continue;
      const can = [...undoable(t.log)];
      const id = rnd(2) ? can[can.length - 1 - rnd(Math.min(6, can.length))] : any(can);
      const here = t.game;
      const p = t.undo(t.log.find((e) => e.id === id));            // throws when playing it again doesn't add up
      undone += 1;
      assert.deepEqual([t.game.step, t.game.round], [here.step, here.round]);
      if (p.also.length) together += 1;
      const g = t.game;
      for (const s of STOCK) assert.ok(g.stock[s.id].left >= 0 && g.stock[s.id].left <= s.total, s.id);
      for (const h of HOUSES) for (const f of ['castles', 'vp', 'supply']) assert.ok(g.houses[h][f] >= 0, `${h} ${f}`);
      for (const d of [1, 2, 3, 4]) {
        const w = g.westeros, piles = [...w.decks[d].draw, ...w.decks[d].discard];
        const later = Object.entries(g.rounds || {}).filter(([r]) => r > g.round).map(([, x]) => x.westeros.revealed[d]);   // cards wait in their round
        assert.equal(new Set(piles).size, piles.length, `deck ${d}: a card twice`);
        assert.deepEqual([...new Set([...piles, w.revealed[d], ...later])].filter(Boolean).sort(), cards.filter((c) => c.deck === d && !c.targaryen).map((c) => c.id).sort(), `deck ${d}`);
      }
      const seats = Object.values(g.council).filter(Boolean);
      assert.equal(new Set(seats).size, seats.length);
      assert.ok(Object.keys(g.loans.held).every((l) => LOAN_CARDS.some((c) => c.id === l)));
      // castles count nothing but the castle taps that still stand
      for (const h of HOUSES) {
        const sum = t.log.filter((e) => !e.undone && e.action && e.action.field === 'castles' && e.action.house === h).reduce((k, e) => k + e.action.delta, 1);
        assert.equal(g.houses[h].castles, sum, `${h} castles`);
      }
    }
  }
  assert.ok(undone > 400 && together > 50, `${undone} undos, ${together} with others`);
});
