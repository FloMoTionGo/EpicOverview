// The line-up of a game: which houses play, which are vassals, which rules are on.
//
// game.setup = { preset, houses: [ids], vassals: [ids], modules: { id: true }, rounds, power,
//                extras: { house: { abilities: [ids], cards, tactic, objective, dowry } } }
// Pure functions, no DOM. A game from before line-ups existed gets legacySetup() (upgradeGame in model.js).
import { HOUSES, HOUSE, HOUSE_IDS, TRACKS, houseName } from './data.js';
import { HOUSE_INFO, OFFICIAL_IDS, STANDS_FOR, abilitiesOf, infoOf, isOfficial, rivalOf } from './houses.js';

// The parts of EPIC that can be left out ("nothing prevents you from cherry-picking", EPIC p. 3).
export const MODULES = [
  { id: 'westeros', name: 'EPIC Westeros decks', text: 'The app shuffles and reveals decks I to IV. Off: your cards stay on the table.' },
  { id: 'wins', name: 'EPIC ways to win', text: '7 Victory Points, a token held for 4 rounds, or a Dynasty. Off: 7 castles only.' },
  { id: 'objectives', name: 'Objective cards', text: 'Score them for Victory Points at the end of a round.' },
  { id: 'tactics', name: 'Tactic cards', text: 'One card per house and round, with an order on it.' },
  { id: 'intrigue', name: 'Intrigue cards', text: 'Single-use cards.' },
  { id: 'council', name: 'Small Council', text: 'Seven seats, bid for with a House card.' },
  { id: 'diplomacy', name: 'Diplomatic Levels', text: 'Truce, Alliance and Dynasty, with their own phase.' },
  { id: 'anytime', name: 'Diplomacy all game long', needs: ['diplomacy'], text: 'House rule: levels change at any time. Off: in their own step.' },
  { id: 'marriage', name: 'Marriages and dowries', needs: ['diplomacy'], text: 'One ring and one dowry card per house.' },
  { id: 'hostages', name: 'Hostages', needs: ['diplomacy'], text: 'Captured House cards, ransom and executions.' },
  { id: 'gold', name: 'Gold and Supply tokens', text: 'EPIC orders, buildings and the Spend Gold step.' },
  { id: 'loans', name: 'EPIC loans', needs: ['gold'], text: '5 Gold and 5 Red loans.' },
  { id: 'mercs', name: 'Mercenaries', needs: ['gold'], text: 'Mercenary units and cards.' },
  { id: 'battles', name: 'EPIC battles', text: 'Sieges, Archers, Flagships, Loot, Mountain, River and Swamp borders.' },
  { id: 'matching', name: 'Matching Forces', text: 'On equal strength both sides take casualties.' },
  { id: 'tides', name: 'Tides of Battle', text: 'A random card per side in every battle.' }
];
const MODULE = Object.fromEntries(MODULES.map((m) => [m.id, m]));
const ALL = MODULES.map((m) => m.id);
const flags = (ids) => Object.fromEntries(ids.map((id) => [id, true]));

const BASE_HOUSES = ['stark', 'lannister', 'baratheon', 'greyjoy', 'tyrell', 'martell'];
const LEGACY_HOUSES = ['lannister', 'tyrell', 'bolton', 'arryn', 'martell', 'greyjoy', 'red', 'tully', 'white'];

// suggest: the order in which houses are added when a player count is picked. vassals: may unplayed houses be
// vassals, and are they by default. extras: what the houses bring with them by default.
export const PRESETS = [
  { id: 'table', name: 'Our table', text: 'EPIC with Bolton, White and Red Targaryen, your own House cards and diplomacy all game long.',
    modules: ALL, suggest: [...LEGACY_HOUSES, 'stark', 'baratheon', 'targaryen'], count: 9, min: 2, max: 9, rounds: 12, power: 7, vassals: 'ask', extras: ['dowry'] },
  { id: 'epic', name: 'Full EPIC', text: 'EPIC v1.75 as printed: nine houses with their abilities and their own cards.',
    modules: ALL.filter((m) => m !== 'anytime'), suggest: [...BASE_HOUSES, 'tully', 'arryn', 'targaryen', 'bolton', 'white', 'red'], count: 9, min: 2, max: 9, rounds: 12, power: 5, vassals: 'all', extras: ['abilities', 'cards', 'tactic', 'objective', 'dowry'] },
  { id: 'mod', name: 'Mother of Dragons', text: 'The base game with the expansion: Arryn, Targaryen and vassals.',
    modules: [], suggest: [...BASE_HOUSES, 'arryn', 'targaryen'], only: true, count: 8, min: 3, max: 8, rounds: 10, power: 7, vassals: 'all', extras: [] },
  { id: 'base', name: 'Base game', text: 'A Game of Thrones, second edition, without expansions.',
    modules: [], suggest: BASE_HOUSES, only: true, count: 6, min: 3, max: 6, rounds: 10, power: 5, vassals: 'none', extras: [] }
];
export const presetOf = (id) => PRESETS.find((p) => p.id === id) || PRESETS[0];
// The houses a preset offers (the base game has no Arryn).
export const offered = (preset) => { const p = presetOf(preset); return p.only ? p.suggest : HOUSE_IDS; };

// ---- extras: what a house brings with it, each one can be left out
export const EXTRA_KINDS = [['cards', 'EPIC House cards'], ['tactic', 'House Tactic'], ['objective', 'House Objective'], ['dowry', 'Dowry card']];
const EXTRA_NEEDS = { tactic: 'tactics', objective: 'wins', dowry: 'marriage' };

// What there is to switch for a house: { abilities: [ability], kinds: [[kind, name]] }. Fan houses have a dowry only.
// With `modules`, only what those rules leave a use for.
export function extrasFor(h, modules = null) {
  const use = (need) => !need || !modules || modules[need];
  return {
    abilities: abilitiesOf(h).filter((a) => !a.always && use(a.needs)),
    kinds: EXTRA_KINDS.filter(([k]) => (isOfficial(h) || k === 'dowry') && !(h === 'targaryen' && k === 'objective') && use(EXTRA_NEEDS[k]))
  };
}
export function presetExtras(preset, h) {
  const on = new Set(presetOf(preset).extras), has = extrasFor(h);
  return { abilities: on.has('abilities') ? has.abilities.map((a) => a.id) : [], ...Object.fromEntries(has.kinds.map(([k]) => [k, on.has(k)])) };
}

// ---- making and changing a line-up
export function makeSetup(preset = 'table', { houses, vassals } = {}) {
  const p = presetOf(preset);
  const s = { preset: p.id, houses: houses || p.suggest.slice(0, p.count), vassals: [], modules: flags(p.modules), rounds: p.rounds, power: p.power, extras: {} };
  s.vassals = vassals || (p.vassals === 'all' ? vassalOptions(s) : []);
  return tidy(s);
}
// Houses in screen order, extras for exactly the houses of the game (a vassal has none).
function tidy(s) {
  const order = (list) => HOUSE_IDS.filter((h) => list.includes(h));
  const houses = order(s.houses);
  return { ...s, houses, vassals: order(s.vassals), extras: Object.fromEntries(houses.map((h) => [h, s.extras[h] || presetExtras(s.preset, h)])) };
}

// The unplayed houses that may be vassals: neither Targaryen (Mother of Dragons p. 3; Red has no vassal card
// either), nor the rival of a player house.
export function vassalOptions(s) {
  if (presetOf(s.preset).vassals === 'none') return [];
  const free = offered(s.preset).filter((h) => h !== 'targaryen' && h !== 'red' && !s.houses.includes(h) && !s.houses.includes(rivalOf(h)));
  return free.filter((h) => isOfficial(h) || !free.includes(rivalOf(h)));
}

// Tap on a house: in or out. Its rival leaves for it; the vassals follow when the preset makes every free house one.
export function toggleHouse(s, h) {
  const p = presetOf(s.preset);
  const inGame = s.houses.includes(h);
  if (!inGame && s.houses.filter((x) => x !== rivalOf(h)).length >= p.max) return s;
  const houses = inGame ? s.houses.filter((x) => x !== h) : [...s.houses.filter((x) => x !== rivalOf(h)), h];
  return withHouses(s, houses);
}
function withHouses(s, houses) {
  const next = { ...s, houses };
  const may = vassalOptions(next);
  const was = vassalOptions(s);
  const all = presetOf(s.preset).vassals === 'all';
  // a house someone took out of the vassals stays out; one that becomes free follows the preset
  next.vassals = may.filter((h) => s.vassals.includes(h) || (all && !was.includes(h)));
  return tidy(next);
}
// Pick a player count: keep who is chosen, add or drop houses in the preset's order.
export function setCount(s, n) {
  const p = presetOf(s.preset);
  let houses = s.houses.slice();
  const order = p.suggest.slice().sort((a, b) => houses.includes(b) - houses.includes(a));
  while (houses.length > n) houses = houses.filter((h) => h !== [...order].reverse().find((x) => houses.includes(x)));
  for (const h of order) if (houses.length < n && !houses.includes(h) && !houses.includes(rivalOf(h))) houses.push(h);
  // Mother of Dragons: no Targaryen with 3 players
  if (s.preset === 'mod' && n === 3 && houses.includes('targaryen')) houses = houses.map((h) => (h === 'targaryen' ? order.find((x) => x !== 'targaryen' && !houses.includes(x)) : h));
  return withHouses(s, houses);
}
export function toggleVassal(s, h) {
  if (!vassalOptions(s).includes(h)) return s;
  return tidy({ ...s, vassals: s.vassals.includes(h) ? s.vassals.filter((x) => x !== h) : [...s.vassals, h] });
}
// A module on brings what it needs; a module off takes along what needs it.
export function toggleModule(s, id) {
  const modules = { ...s.modules };
  if (modules[id]) {
    delete modules[id];
    for (const m of MODULES) if ((m.needs || []).includes(id)) delete modules[m.id];
  } else for (const m of [id, ...(MODULE[id].needs || [])]) modules[m] = true;
  return { ...s, modules };
}
export function toggleExtra(s, h, kind, ability) {
  const x = s.extras[h];
  const next = kind === 'abilities'
    ? { ...x, abilities: x.abilities.includes(ability) ? x.abilities.filter((a) => a !== ability) : [...x.abilities, ability] }
    : { ...x, [kind]: !x[kind] };
  return { ...s, extras: { ...s.extras, [h]: next } };
}
// Everything of a house, or nothing.
export function setAllExtras(s, h, on) {
  const has = extrasFor(h);
  return { ...s, extras: { ...s.extras, [h]: { abilities: on ? has.abilities.map((a) => a.id) : [], ...Object.fromEntries(has.kinds.map(([k]) => [k, on])) } } };
}

// Why this line-up can't be played, or '' when it can.
export function setupProblem(s) {
  if (!s || !Array.isArray(s.houses) || !Array.isArray(s.vassals) || !s.modules || !s.extras) return 'This line-up is not complete.';
  const p = presetOf(s.preset), all = [...s.houses, ...s.vassals];
  const strange = all.find((h) => !offered(s.preset).includes(h));
  if (strange) return `${houseName(strange)} is not part of ${p.name}.`;
  if (new Set(all).size !== all.length) return 'A house can only be in the game once.';
  const pair = all.find((h) => all.includes(rivalOf(h)));
  if (pair) return `${houseName(pair)} and ${houseName(rivalOf(pair))} use the same place on the board: pick one of them.`;
  if (s.vassals.some((h) => !vassalOptions(s).includes(h))) return `${houseName(s.vassals.find((h) => !vassalOptions(s).includes(h)))} can't be a vassal here.`;
  if (s.houses.length < p.min) return `Pick at least ${p.min} houses.`;
  if (s.houses.length > p.max) return `${p.name} has room for ${p.max} houses.`;
  if (s.preset === 'mod' && s.houses.length === 3 && s.houses.includes('targaryen')) return 'Mother of Dragons leaves Targaryen out with 3 players.';
  if (!Number.isInteger(s.rounds) || s.rounds < 1 || s.rounds > 20) return 'Pick a number of rounds.';
  const lacks = MODULES.find((m) => s.modules[m.id] && (m.needs || []).some((n) => !s.modules[n]));
  if (lacks) return `${lacks.name} needs ${MODULE[lacks.needs[0]].name}.`;
  return '';
}

// The line-up of every game from before 2026-12-31.
export const legacySetup = () => makeSetup('table', { houses: LEGACY_HOUSES });
const LEGACY = legacySetup();

// ---- questions about a game
export const setupOf = (g) => (g && g.setup) || LEGACY;
export const playersOf = (g) => setupOf(g).houses;
export const vassalsOf = (g) => setupOf(g).vassals;
export const housesOf = (g) => playersOf(g).map((h) => HOUSE[h]);              // as { id, name, color }
export const allHousesOf = (g) => [...playersOf(g), ...vassalsOf(g)].map((h) => HOUSE[h]);
export const isPlayer = (g, h) => playersOf(g).includes(h);
export const roundsOf = (g) => setupOf(g).rounds;
export const on = (g, module) => Boolean(setupOf(g).modules[module]);

// Does house h bring this extra ('cards', 'tactic', 'objective', 'dowry') in this game?
export function hasExtra(g, h, kind) {
  const x = setupOf(g).extras[h];
  return Boolean(x && x[kind]) && (!EXTRA_NEEDS[kind] || on(g, EXTRA_NEEDS[kind]));
}
export const withExtra = (g, kind) => playersOf(g).filter((h) => hasExtra(g, h, kind));
// The abilities house h has in this game.
export function abilitiesIn(g, h) {
  const x = setupOf(g).extras[h];
  if (!x) return [];
  return abilitiesOf(h).filter((a) => (a.always || x.abilities.includes(a.id)) && (!a.needs || on(g, a.needs)));
}
export const hasAbility = (g, h, id) => abilitiesIn(g, h).some((a) => a.id === id);
// Once per game: the round it was used in, or null.
export const usedIn = (g, h, id) => (g.used || {})[`${h}.${id}`] ?? null;

// ---- starting order on the influence tracks
// Each list goes from first to last. EPIC: setup cards; Mother of Dragons p. 12; base game: player screens.
const ORDER = {
  mod: { throne: ['baratheon', 'lannister', 'stark', 'martell', 'greyjoy', 'tyrell', 'arryn', 'targaryen'],
    blade: ['greyjoy', 'tyrell', 'martell', 'arryn', 'stark', 'baratheon', 'lannister', 'targaryen'],
    raven: ['lannister', 'stark', 'martell', 'tyrell', 'arryn', 'baratheon', 'greyjoy', 'targaryen'] },
  base: { throne: ['baratheon', 'lannister', 'stark', 'martell', 'greyjoy', 'tyrell'],
    blade: ['greyjoy', 'tyrell', 'martell', 'stark', 'baratheon', 'lannister'],
    raven: ['lannister', 'stark', 'martell', 'baratheon', 'tyrell', 'greyjoy'] }
};
const place = (preset, track, h) => {
  const id = STANDS_FOR[h] || h;
  return ORDER[preset] ? ORDER[preset][track].indexOf(id) : HOUSE_INFO[id].tracks[TRACKS.findIndex((t) => t.id === track)];
};
// The houses of a line-up on one track, first to last; a fan house stands where its printed house stands.
// Mother of Dragons p. 4: a vassal in the top three sends all vassals to the end. EPIC p. 19: never first.
export function startOrder(s, track) {
  const by = (list) => list.slice().sort((a, b) => place(s.preset, track, a) - place(s.preset, track, b));
  const all = by([...s.houses, ...s.vassals]);
  const vassal = (h) => s.vassals.includes(h);
  if (s.preset === 'mod' && all.slice(0, 3).some(vassal)) {
    const last = all.filter((h) => h === 'targaryen');
    return [...all.filter((h) => !vassal(h) && h !== 'targaryen'), ...all.filter(vassal), ...last];
  }
  const first = all.findIndex((h) => !vassal(h));
  return first > 0 ? [all[first], ...all.filter((h, i) => i !== first)] : all;
}
// Who starts with the three tokens. Only when every player house has a printed place: a table with fan houses
// decides that itself.
export function startHolders(s) {
  const known = s.houses.every(isOfficial);
  return Object.fromEntries(TRACKS.map((t) => [t.id, known ? startOrder(s, t.id)[0] || null : null]));
}

// One line about a line-up: "Full EPIC, 6 players, 3 vassals, 12 rounds".
export function setupText(s) {
  const p = presetOf(s.preset);
  const same = JSON.stringify(Object.keys(s.modules).sort()) === JSON.stringify(p.modules.slice().sort());
  return [`${p.name}${same ? '' : ' with changed rules'}`, `${s.houses.length} players`,
    ...(s.vassals.length ? [`${s.vassals.length} ${s.vassals.length === 1 ? 'vassal' : 'vassals'}`] : []), `${s.rounds} rounds`].join(', ');
}
export { HOUSES, OFFICIAL_IDS, infoOf };
