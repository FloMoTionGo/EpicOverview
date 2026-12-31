// A new game, and "Change the line-up" while the table gathers: which game, who plays, which vassals, which rules,
// what every house brings along. The draft stays on this device (ui.draft) until the last button sends it.
import { houseName, sigil, HOUSE } from '../core/data.js';
import { rivalOf, isOfficial } from '../core/houses.js';
import { PRESETS, MODULES, presetOf, offered, makeSetup, setCount, toggleHouse, vassalOptions, toggleVassal, toggleModule, toggleExtra, setAllExtras,
  extrasFor, setupProblem, setupText } from '../core/setup.js';
import { header } from '../ui/chrome.js';
import { esc, act, BAR } from '../ui/kit.js';

const PAGES = [['game', 'Game'], ['houses', 'Houses'], ['vassals', 'Vassals'], ['rules', 'Rules'], ['extras', 'House extras']];
const ROUNDS = [10, 12];

// The extras a house can have under the rules of this line-up; none: nothing to ask.
const extrasIn = (s, h) => extrasFor(h, s.modules);
const hasExtras = (s, h) => { const x = extrasIn(s, h); return x.abilities.length + x.kinds.length > 0; };
export const pagesOf = (s) => PAGES.filter(([id]) => (id === 'vassals' ? vassalOptions(s).length > 0 : id === 'extras' ? s.houses.some((h) => hasExtras(s, h)) : true));

// fresh: a new game; otherwise the line-up of the game that is gathering.
export const newDraft = (setup, fresh) => ({ setup: setup || makeSetup(), fresh: Boolean(fresh), page: 'game', open: null });

// What the buttons do to the draft (app.js: every action 'draft/…'). Pure.
const CHANGE = {
  preset: (s, p) => (p.preset === s.preset ? s : makeSetup(p.preset)),
  count: (s, p) => setCount(s, p.n),
  house: (s, p) => toggleHouse(s, p.house),
  vassal: (s, p) => toggleVassal(s, p.house),
  module: (s, p) => toggleModule(s, p.id),
  rounds: (s, p) => ({ ...s, rounds: p.n }),
  extra: (s, p) => toggleExtra(s, p.house, p.kind, p.ability),
  all: (s, p) => setAllExtras(s, p.house, p.on),
  every: (s, p) => s.houses.reduce((x, h) => setAllExtras(x, h, p.on), s)
};
export function changeDraft(d, what, p = {}) {
  if (what === 'page') return { ...d, page: p.page };
  if (what === 'open') return { ...d, open: d.open === p.house ? null : p.house };
  return CHANGE[what] ? { ...d, setup: CHANGE[what](d.setup, p) } : d;
}

// ---- parts
const NOTE = 'margin:0;font-size:16px;line-height:1.35;color:#b9a88a';
const grid = (cols, gap, html, extra = '') => `<div ${extra} style="display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:${gap}px">${html}</div>`;
const look = (on) => (on ? 'border:3px solid #ead08a;background:rgba(201,162,76,.16)' : 'border:1px solid #5a4330;background:rgba(59,42,29,.55)');
const tick = (on) => `<span aria-hidden="true" style="flex:none;width:26px;height:26px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font:600 16px ${BAR};${on ? 'background:#c9a24c;color:#211710' : 'border:1px solid #8a7a62;color:transparent'}">✓</span>`;
const small = (on = false, pad = 16) => `min-height:48px;box-sizing:border-box;padding:0 ${pad}px;border-radius:12px;font:600 16px ${BAR};${on ? 'border:0;background:#e8d7ae;color:#2a2017' : 'border:1px solid #5a4330;background:#3b2a1d;color:#eadfc8'}`;

function houseTile(ctx, { h, on, sub, action, off }) {
  const narrow = ctx.narrow;
  return `<button type="button" role="switch" aria-checked="${on}" ${off ? 'aria-disabled="true"' : ''} ${action} style="min-width:0;min-height:${narrow ? 62 : 70}px;display:flex;align-items:center;gap:${narrow ? 7 : 12}px;padding:6px ${narrow ? 8 : 12}px;border-radius:12px;color:#eadfc8;text-align:left;${look(on)};border-top:4px solid ${HOUSE[h].color};${off ? 'opacity:.5' : ''}">`
    + `<img src="${sigil(h)}" alt="" style="width:${narrow ? 34 : 46}px;height:${narrow ? 34 : 46}px;flex:none">`
    + `<span style="flex:1;min-width:0;line-height:1.15"><span style="display:block;font-size:${narrow ? 16 : 19}px;font-weight:600">${esc(houseName(h))}</span>`
    + `${sub ? `<span style="font:500 14px ${BAR};color:#b9a88a">${esc(sub)}</span>` : ''}</span>${tick(on)}</button>`;
}
// A line with a switch: a rule, an ability, a card.
function switchRow({ on, name, text, action }) {
  return `<button type="button" role="switch" aria-checked="${on}" ${action} style="min-width:0;min-height:60px;display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:12px;color:#eadfc8;text-align:left;${on ? 'border:1px solid #c9a24c;background:rgba(201,162,76,.14)' : 'border:1px solid #4a3626;background:rgba(59,42,29,.4)'}">`
    + `<span style="flex:1;min-width:0;line-height:1.2"><span style="display:block;font-size:18px;font-weight:600">${esc(name)}</span><span style="display:block;margin-top:2px;font-size:15px;color:#b9a88a">${esc(text)}</span></span>`
    + `<span aria-hidden="true" style="flex:none;width:46px;height:26px;box-sizing:border-box;border-radius:13px;padding:3px;display:flex;justify-content:${on ? 'flex-end;background:#c9a24c' : 'flex-start;background:#4a3626'}"><span style="width:20px;height:20px;border-radius:50%;background:${on ? '#211710' : '#b9a88a'}"></span></span></button>`;
}

// ---- pages
const VIEW = {
  game: (ctx, s) => ({ title: 'Which game do you play?', html: grid(ctx.narrow ? 1 : 2, 12, PRESETS.map((p) => {
    const on = p.id === s.preset;
    return `<button type="button" role="radio" aria-checked="${on}" ${act('draft/preset', { preset: p.id })} style="min-height:104px;display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:14px;color:#eadfc8;text-align:left;${look(on)}">`
      + `<span style="flex:1;min-width:0;line-height:1.25"><span style="display:block;font-size:22px;font-weight:600">${esc(p.name)}</span><span style="display:block;margin-top:2px;font-size:16px">${esc(p.text)}</span>`
      + `<span style="display:block;margin-top:4px;font:500 14px ${BAR};color:#b9a88a">${p.min} to ${p.max} players, ${p.rounds} rounds, ${p.power} Power${p.modules.includes('gold') ? ' and 1 Gold' : ''} at the start</span></span>${tick(on)}</button>`;
  }).join(''), 'role="radiogroup" aria-label="Game"') + `<p style="${NOTE}">This sets everything on the next pages. Change what you like there, or open the table right away.</p>` }),

  houses: (ctx, s) => {
    const p = presetOf(s.preset), n = s.houses.length;
    const counts = Array.from({ length: p.max - p.min + 1 }, (_, i) => p.min + i);
    const tiles = offered(s.preset).map((h) => {
      const on = s.houses.includes(h), rival = rivalOf(h), swap = !on && s.houses.includes(rival);
      const full = !on && !swap && n >= p.max;
      const sub = swap ? `in place of ${houseName(rival)}` : full ? 'the table is full' : s.vassals.includes(h) ? 'vassal' : '';
      return houseTile(ctx, { h, on, sub, off: full, action: act('draft/house', { house: h }) });
    }).join('');
    return { title: 'How many players, and which houses?',
      html: `<div role="group" aria-label="Number of players" style="display:flex;gap:${ctx.narrow ? 5 : 8}px">${counts.map((k) => `<button type="button" aria-pressed="${k === n}" aria-label="${k} players" ${act('draft/count', { n: k })} style="${small(k === n)};${ctx.narrow ? 'flex:1 1 0;min-width:0' : 'min-width:60px'};padding:0;font-size:20px">${k}</button>`).join('')}</div>
        ${grid(ctx.narrow ? 2 : 3, ctx.narrow ? 6 : 10, tiles, 'role="group" aria-label="Houses"')}
        <p style="${NOTE}">Tap a house to add it or take it out.${offered(s.preset).some((h) => !isOfficial(h)) ? ' These pairs share a place on the board, so only one of the two can play: Bolton and Stark, White Targaryen and Baratheon, Red Targaryen and Targaryen.' : ''}</p>` };
  },

  vassals: (ctx, s) => ({ title: 'Which of the other houses are vassals?',
    html: `${grid(ctx.narrow ? 2 : 3, ctx.narrow ? 6 : 10, vassalOptions(s).map((h) => houseTile(ctx, { h, on: s.vassals.includes(h), action: act('draft/vassal', { house: h }) })).join(''), 'role="group" aria-label="Vassals"')}
      <p style="${NOTE}">A vassal stands on the board without a player; in every Planning phase a house takes command of it. A house you leave out here is not in the game. Targaryen is never a vassal.</p>` }),

  rules: (ctx, s) => ({ title: 'Which rules do you play with?',
    html: `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-size:18px;font-weight:600;margin-right:6px">Length</span>${ROUNDS.map((n) => `<button type="button" aria-pressed="${s.rounds === n}" ${act('draft/rounds', { n })} style="${small(s.rounds === n)}">${n} rounds</button>`).join('')}</div>
      ${grid(ctx.narrow ? 1 : 2, 8, MODULES.map((m) => switchRow({ on: Boolean(s.modules[m.id]), name: m.name, text: m.text + (m.needs ? ` Needs ${m.needs.map((x) => MODULES.find((y) => y.id === x).name).join(' and ')}.` : ''), action: act('draft/module', { id: m.id }) })).join(''))}` }),

  extras: (ctx, s, d) => {
    const row = (h) => {
      const has = extrasIn(s, h), x = s.extras[h], all = has.abilities.length + has.kinds.length;
      const on = has.abilities.filter((a) => x.abilities.includes(a.id)).length + has.kinds.filter(([k]) => x[k]).length;
      const head = `<img src="${sigil(h)}" alt="" style="width:40px;height:40px;flex:none"><span style="flex:1;min-width:0;line-height:1.15"><span style="display:block;font-size:${ctx.narrow ? 17 : 19}px;font-weight:600">${esc(houseName(h))}</span>`
        + `<span style="font:500 14px ${BAR};color:#b9a88a">${all ? (on === all ? 'everything' : on ? `${on} of ${all}` : 'nothing extra') : 'no cards of its own under these rules'}</span></span>`;
      if (!all) return `<section style="display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:12px;border:1px solid #4a3626">${head}</section>`;
      const open = d.open === h, pad = ctx.narrow ? 11 : 16;
      const list = !open ? '' : grid(ctx.narrow ? 1 : 2, 8, has.abilities.map((a) => switchRow({ on: x.abilities.includes(a.id), name: a.name, text: a.text + (a.once ? ' Once per game.' : ''), action: act('draft/extra', { house: h, kind: 'abilities', ability: a.id }) }))
        .concat(has.kinds.map(([k, name]) => switchRow({ on: Boolean(x[k]), name, text: KIND_TEXT[k], action: act('draft/extra', { house: h, kind: k }) }))).join(''));
      return `<section aria-label="${esc(houseName(h))}" style="display:flex;flex-direction:column;gap:8px;padding:8px 12px;border-radius:12px;border:1px solid #5a4330;background:rgba(59,42,29,.35)">
        <div style="display:flex;align-items:center;gap:${ctx.narrow ? 8 : 12}px;flex-wrap:wrap">${head}<span style="display:flex;gap:6px">
          <button type="button" aria-pressed="${on === all}" ${act('draft/all', { house: h, on: true })} style="${small(on === all, pad)}">All</button>
          <button type="button" aria-pressed="${on === 0}" ${act('draft/all', { house: h, on: false })} style="${small(on === 0, pad)}">None</button>
          <button type="button" aria-expanded="${open}" ${act('draft/open', { house: h })} style="${small(false, pad)}">${open ? 'Close' : 'Choose…'}</button></span></div>${list}</section>`;
    };
    return { title: 'What does each house bring along?',
      html: `<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" ${act('draft/every', { on: true })} style="${small()}">Everything for every house</button><button type="button" ${act('draft/every', { on: false })} style="${small()}">Nothing for anyone</button></div>
        <div style="display:flex;flex-direction:column;gap:8px">${s.houses.map(row).join('')}</div>` };
  }
};
const KIND_TEXT = {
  cards: 'Two sets of seven: set A from the start, set B from round 7.', tactic: 'One more Tactic card that only this house has.',
  objective: '1 Victory Point in every round in which the house meets it.', dowry: 'Goes to the other house at a marriage.'
};

export function renderNewGame(ctx) {
  const d = ctx.ui.draft, s = d.setup, narrow = ctx.narrow;
  const pages = pagesOf(s);
  const at = Math.max(0, pages.findIndex(([id]) => id === d.page));     // a page can go away: no vassals left to pick
  const { title, html } = VIEW[pages[at][0]](ctx, s, d);
  const why = setupProblem(s);
  const next = pages[at + 1], prev = pages[at - 1];
  const nav = `<nav aria-label="Steps of the line-up" style="display:flex;gap:${narrow ? 4 : 8}px;flex-wrap:wrap">${pages.map(([id, name], i) => `<button type="button" ${i === at ? 'aria-current="step"' : ''} ${act('draft/page', { page: id })} style="min-height:44px;padding:0 ${narrow ? 10 : 16}px;border-radius:22px;font:600 15px ${BAR};${i === at ? 'border:0;background:#e8d7ae;color:#2a2017' : 'border:1px solid #5a4330;background:#2b1f16;color:#eadfc8'}">${narrow ? '' : `${i + 1}. `}${esc(narrow && id === 'extras' ? 'Extras' : name)}</button>`).join('')}</nav>`;
  const b = `min-height:54px;box-sizing:border-box;padding:0 ${narrow ? 14 : 22}px;border-radius:14px;font-size:18px;font-weight:600;`;
  const plain = `${b}border:1px solid #5a4330;background:#3b2a1d;color:#eadfc8`;
  const foot = `<footer style="flex:none;display:flex;flex-direction:column;gap:8px;padding:${narrow ? '10px 12px' : '12px 28px'};border-top:1px solid #5a4330;background:#1a120c">
      <p role="status" style="margin:0;font:600 15px ${BAR};line-height:1.25;color:${why ? '#f0a090' : '#ead08a'}">${esc(why || setupText(s))}</p>
      <div style="display:flex;gap:${narrow ? 8 : 10}px;flex-wrap:wrap">
        <button type="button" ${prev ? act('draft/page', { page: prev[0] }) : act('setup/cancel')} style="${plain}">${prev ? 'Back' : 'Cancel'}</button>
        ${next ? `<button type="button" ${act('draft/page', { page: next[0] })} style="${plain};${narrow ? 'flex:1' : ''}">Next: ${esc(next[1])}</button>` : ''}
        ${narrow ? '' : '<span style="flex:1"></span>'}
        <button type="button" ${act('setup/save')} ${why ? 'aria-disabled="true"' : ''} style="${b}border:0;background:#c9a24c;color:#211710;${narrow ? 'flex:1 1 100%;' : ''}${why ? 'opacity:.45' : ''}">${d.fresh ? 'Open the table' : 'Use this line-up'}</button>
      </div></footer>`;
  const main = `<main class="k-main k-newgame" style="flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:14px;padding:${narrow ? '12px' : '16px 28px'}">
      ${nav}<h1 style="margin:0;font-size:${narrow ? 26 : 32}px;line-height:1.1">${esc(title)}</h1>${html}</main>`;
  const chip = `<span style="font:600 14px ${BAR};padding:4px 10px;border-radius:99px;border:1px solid #c9a24c;color:#ead08a">${d.fresh ? 'New game' : 'Line-up'}</span>`;
  return `<div class="k-root" style="box-sizing:border-box;display:flex;flex-direction:column;background:#211710;color:#eadfc8;font-family:'EB Garamond',Georgia,serif;overflow:hidden">${header({ round: 1, setup: s }, null, { status: chip, noUndo: true })}${main}${foot}</div>`;
}
