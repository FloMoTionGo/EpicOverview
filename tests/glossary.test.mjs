// The Glossary for every line-up: all sections, all houses, every picture exists.  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { newGame, exampleGame } from '../web/js/core/model.js';
import { HOUSES, HOUSE_IDS, ROLES, ROLE_TEXT } from '../web/js/core/data.js';
import { OFFICIAL_IDS } from '../web/js/core/houses.js';
import { PRESETS, makeSetup, setCount, toggleExtra, toggleModule } from '../web/js/core/setup.js';
import { UNITS, unitIn, setupGuide } from '../web/js/core/glossary.js';
import { renderGlossary, SECTIONS } from '../web/js/views/glossary.js';
import { clean } from './clean.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(`../web/data/${f}`, import.meta.url), 'utf8'));
const cards = read('westeros.json').cards, houseCards = read('house-cards.json');
const show = (g, path, extra = {}) => clean(renderGlossary({ game: g, house: 'greyjoy', ui: {}, narrow: false, houseCards, path, ...extra }), path.join('/'));
const game = (setup) => ({ ...newGame({ cards, setup }), phase: 'playing' });
const text = (g) => setupGuide(g).flatMap((s) => [s.title, ...s.lines, ...s.list.map((x) => x.join(': ')), ...s.after]).join('\n');

test('every section and house page renders for every preset and count; its pictures exist', () => {
  const seen = new Set();
  for (const p of PRESETS) for (let n = p.min; n <= p.max; n++) {
    const g = game(setCount(makeSetup(p.id), n));
    for (const narrow of [false, true]) {
      for (const [id] of SECTIONS) for (const phase of ['playing', 'gathering']) for (const m of show({ ...g, phase }, [id], { narrow }).matchAll(/assets\/[^"]+\.webp/g)) seen.add(m[0]);
      for (const h of HOUSE_IDS) for (const m of show(g, ['houses', h], { narrow }).matchAll(/assets\/[^"]+\.webp/g)) seen.add(m[0]);
    }
  }
  assert.ok(seen.size > 160, `${seen.size} pictures`);
  for (const f of seen) for (const x of [f, f.replace(/-t\.webp$/, '-z.webp')]) assert.ok(existsSync(new URL(`../web/${x}`, import.meta.url)), x);
});

test('house cards: nine houses with two sets of seven', () => {
  assert.deepEqual(Object.keys(houseCards).sort(), OFFICIAL_IDS.slice().sort());
  for (const [h, l] of Object.entries(houseCards)) for (const set of ['A', 'B']) assert.equal(l.filter((c) => c.set === set).length, 7, `${h} ${set}`);
});

test('units follow the rules in play', () => {
  const at = (setup, id) => unitIn(game(setup), UNITS.find((u) => u.id === id));
  assert.match(JSON.stringify(at(makeSetup('epic'), 'siege').facts), /2 defending/);
  assert.match(JSON.stringify(at(makeSetup('base'), 'siege').facts), /attacking a Castle/);
  assert.equal(at(makeSetup('base'), 'archer').inPlay, false);
  assert.ok(at(makeSetup('base'), 'archer').rules.length, 'a unit that is out keeps its explanation');
  assert.equal(at(makeSetup('epic'), 'dragon').inPlay, true);
  assert.equal(at(makeSetup('table'), 'dragon').inPlay, false);
  assert.equal(at(makeSetup('epic'), 'raider').inPlay, true);
  assert.equal(at(toggleExtra(makeSetup('epic'), 'greyjoy', 'abilities', 'raiders'), 'raider').inPlay, false);
});

test('the setup guide is the one of this line-up', () => {
  const epic = text(game(setCount(makeSetup('epic'), 6)));
  assert.match(epic, /5 Power and 1 Gold\. Lannister starts with 6 Gold/);
  assert.match(epic, /arryn: .*\(vassal\)/);
  assert.match(epic, /1 Raider in Harlaw/);
  assert.match(text(game(toggleExtra(makeSetup('epic'), 'greyjoy', 'abilities', 'raiders'))), /1 Knight in Harlaw/);
  assert.match(text(game(makeSetup('epic'))), /Targaryen starts with 1 Victory Point/);
  const table = text(game(makeSetup('table')));
  assert.match(table, /7 Power and 1 Gold/);
  assert.match(table, /bolton: .*setup card of Stark/);
  assert.match(table, /red: no setup card of its own/);
  assert.doesNotMatch(table, /Dragon in|set A/);
  const base = text(game(setCount(makeSetup('base'), 3)));
  assert.match(base, /14 neutral force tokens/);
  assert.match(base, /King’s Court overlay/);
  assert.doesNotMatch(base, /Gold|Objective|Tactic|Diplomatic|Braavos/);
  const mod = text(game(setCount(makeSetup('mod'), 5)));
  assert.match(mod, /every vassal starts on 4/);
  assert.match(mod, /7 Power\./);
  assert.doesNotMatch(text(game(toggleModule(makeSetup('epic'), 'loans'))), /Gold loans/);
});

test('it says what this game leaves out, and where dowries and seats are now', () => {
  const g = exampleGame({ cards });
  assert.match(show(g, ['dowries']), /Now with Tyrell/);
  assert.match(show(g, ['dowries']), /aria-label="Dowry of Bolton"/);
  assert.match(show(g, ['council']), /Lannister<\/p>/);
  assert.doesNotMatch(show(g, ['diplomacy']), /plays without/);
  assert.match(show(game(makeSetup('base')), ['diplomacy']), /plays without Diplomatic Levels/);
  assert.match(show(game(makeSetup('table')), ['houses', 'bolton']), /without printed cards of its own/);
  assert.match(show({ ...game(makeSetup('epic')), used: { 'stark.direwolves': 4 } }, ['houses', 'stark']), /used in round 4/);
  assert.match(show(g, ['units'], { ui: { zoom: 'cards/dowry/dowry-stark-f', zoomAlt: 'x' } }), /role="dialog"/);
  for (const r of ROLES) assert.ok(ROLE_TEXT[r.id], r.id);
  assert.match(show(g, ['nonsense']), /Siege Engine/);
  assert.equal(HOUSES.length, 12);
});
