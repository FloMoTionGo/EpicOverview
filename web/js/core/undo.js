// Undo any action of the Log, not only the newest one. Pure functions, no DOM.
//
// Every Log entry keeps the action behind it. To take one back, the later actions are played again without it.
// A later action depends on it when it is no longer possible then, or when it would come out differently
// (another card, another level). Those have to go too; the player is asked first (app.js).
//
// frames are the versions of the game from GET /api/games/current/history: { v: version, e: log entry, g: game }.
import { reduce, RuleError } from './reducer.js';
import { upgradeGame } from './model.js';
import { level } from './rules.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const isUndo = (e) => e.kind === 'undo';
// Next, Previous and a tap on another step: not shown in the Log and not undone on their own (Previous does that).
// The start of a round is a change like any other: it clears the round, and Previous can't go back past it.
export const isMove = (e) => e.kind === 'move';
const isStep = (a) => a.type.startsWith('step/');

// Joining and starting the game stay, and so does everything before them. The same goes for entries without an
// action: a new, imported or example game, and changes made before the app kept the action.
const STAYS = new Set(['gather/join', 'game/start']);
const stays = (e) => !isUndo(e) && (!e.action || STAYS.has(e.action.type));

const fence = (log) => log.reduce((v, e) => (stays(e) ? Math.max(v, e.version) : v), 0);

// The ids of the Log entries that can be undone.
export function undoable(log) {
  const after = fence(log);
  return new Set(log.filter((e) => e.version > after && !e.undone && !isUndo(e) && !isMove(e)).map((e) => e.id));
}

// The newest action of a house that is still standing: what the Undo button takes back.
export function lastOwn(log, house) {
  const can = undoable(log);
  for (let i = log.length - 1; i >= 0; i--) if (log[i].house === house && can.has(log[i].id)) return log[i];
  return null;
}

// The version to start from: before the entry, and holding nothing that was undone later on.
export function baseVersion(log, id) {
  let v = log.find((e) => e.id === id).version - 1;
  const after = fence(log);
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.version <= v && e.version > after && e.undone && e.undoneVersion > v) v = e.version - 1;
  }
  return v;
}

// ---- what an action did, and whether it does the same without the undone one

// Numbers that several actions add to: only the change counts, not the total ("castles 3 → 4" is still +1 at 2 → 3).
const COUNTER = /^(houses\.[^.]+\.(castles|vp|obj|supply)|stock\.[^.]+\.left)$/;
// Bookkeeping that follows from the rest.
const IGNORED = new Set(['seed', 'nextId', 'westeros.trackBid']);

function leaves(x, path = '', out = new Map()) {
  if (x && typeof x === 'object' && !Array.isArray(x)) for (const [k, v] of Object.entries(x)) leaves(v, path ? `${path}.${k}` : k, out);
  else if (!IGNORED.has(path)) out.set(path, x);
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// What a list gained and lost, whatever the order.
function listChange(before, after) {
  const n = new Map();
  for (const x of after || []) n.set(JSON.stringify(x), (n.get(JSON.stringify(x)) || 0) + 1);
  for (const x of before || []) n.set(JSON.stringify(x), (n.get(JSON.stringify(x)) || 0) - 1);
  return [...n].filter(([, k]) => k).sort(([a], [b]) => (a < b ? -1 : 1));
}

// b1 → a1 is what the action did, b2 → a2 what it does without the undone one.
function sameEffect(action, b1, a1, b2, a2) {
  // a new round also tidies up after the last one; that may find less to tidy
  if (isStep(action)) return a1.step === a2.step && a1.round === a2.round;
  const [B1, A1, B2, A2] = [b1, a1, b2, a2].map((g) => leaves(g));
  for (const p of new Set([...B1.keys(), ...A1.keys(), ...B2.keys(), ...A2.keys()])) {
    const x1 = B1.get(p), y1 = A1.get(p), x2 = B2.get(p), y2 = A2.get(p);
    if (same(x1, y1) && same(x2, y2)) continue;                    // not touched
    if (same(y1, y2)) continue;                                    // the same in the end
    if (COUNTER.test(p) && y1 - x1 === y2 - x2) continue;
    if ((Array.isArray(y1) || Array.isArray(y2)) && same(listChange(x1, y1), listChange(x2, y2))) continue;
    return false;
  }
  return true;
}

// What an action was based on without it showing in what it changed: the card it was about, the level it broke.
const top = (g, d) => g.westeros.decks[d].draw[0] ?? null;
const READS = {
  'westeros/deck4': (g) => g.westeros.revealed[4],
  'westeros/laws': (g, a) => g.westeros.revealed[a.deck],
  'westeros/peek': (g, a) => (a.kind === 'maester' ? a.decks : [4]).map((d) => top(g, d)),
  'westeros/raven': (g) => top(g, 4),
  'council/use': (g, a) => g.council[a.role],
  'relation/break': (g, a) => level(g, a.a, a.b)
};
const sameBasis = (a, g1, g2) => !READS[a.type] || same(READS[a.type](g1, a), READS[a.type](g2, a));

// ---- the undo itself

// Play one entry on `game`. `then` is the game as it was right before the entry: it gives the shuffle seed and
// where the table stood, so an undone round doesn't move the record of a loan to another step.
function play(game, e, then, cards, steps = true) {
  const g = { ...game, seed: then.seed, nextId: then.nextId };
  if (!isStep(e.action) || steps) Object.assign(g, { step: then.step, round: then.round });
  const out = reduce(g, e.action, { cards, house: e.house }).game;
  if (!isStep(e.action)) Object.assign(out, { step: game.step, round: game.round });
  return out;
}

function sorted(x) {
  if (Array.isArray(x)) return x.map(sorted);
  if (x && typeof x === 'object') return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])]));
  return x;
}
const print = (g) => JSON.stringify(sorted({ ...g, seed: 0, nextId: 0 }));

// Work out undoing entry `id` -> { entry, also: [the later entries that go with it, moves too], game: the game afterwards }.
// Throws a RuleError with a message for the player when it can't be done.
export function planUndo({ log, frames, game, id, cards }) {
  const entry = log.find((e) => e.id === id);
  if (!entry) throw new RuleError('That action is not in the Log any more.');
  if (entry.undone) throw new RuleError('That action is already undone.');
  if (!undoable(log).has(id)) throw new RuleError('That action can\'t be undone.');

  const at = new Map(frames.map((f) => [f.v, f.g]));
  const gameAt = (v) => {
    if (!at.has(v)) throw new RuleError('The history of this game has a gap, so this action can\'t be undone.');
    return upgradeGame(clone(at.get(v)), cards);
  };
  const from = baseVersion(log, id);
  const standing = log.filter((e) => e.version > from && !e.undone && !isUndo(e)).sort((a, b) => a.version - b.version);

  const backToRound = isStep(entry.action);                        // undoing the start of a round
  let was = gameAt(from);                                          // with the entry, as it was played
  let now = null;                                                  // without it, once the replay gets there
  const also = [];
  for (const e of standing) {
    const then = gameAt(e.version - 1);
    let after;
    try { after = play(was, e, then, cards); } catch (err) {
      if (err instanceof RuleError) break;                         // caught by the check below
      throw err;
    }
    if (e.id === id) now = was;
    else if (now) {
      let next = null;
      try { next = play(now, e, then, cards, !backToRound); } catch (err) { if (!(err instanceof RuleError)) throw err; }
      if (next && isStep(e.action) && !backToRound) now = { ...next, step: after.step, round: after.round };   // the table stays where it is
      else if (next && sameBasis(e.action, was, now) && sameEffect(e.action, was, after, now, next)) now = next;
      else also.push(e);
    }
    was = after;
  }
  // Playing everything again has to lead to the game on the table; if not, the result can't be trusted.
  if (!now || print(was) !== print(upgradeGame(clone(game), cards))) throw new RuleError('This game was played with different app versions, so this action can\'t be undone.');
  return { entry, also, game: { ...now, seed: game.seed, nextId: game.nextId } };
}
