// Glossary tab: units, setup step by step, Diplomatic Levels, dowries, Small Council, houses.
// Routes: #/glossary/<section>, #/glossary/houses/<house>. It explains the whole game and says what this one plays with.
import { HOUSES, ROLES, ROLE_TEXT, TRACKS, houseName, sigil } from '../core/data.js';
import { HOUSE_INFO, OFFICIAL_IDS, STANDS_FOR, infoOf, isOfficial, rivalOf } from '../core/houses.js';
import { on, hasAbility, hasExtra, isPlayer, playersOf, vassalsOf, setupText, setupOf } from '../core/setup.js';
import { UNITS, unitIn, LEVEL_INFO, LEVEL_MOVES, levelRules, needed, setupGuide } from '../core/glossary.js';
import { LEVEL_SHIELD } from '../core/rules.js';
import { frame, header } from '../ui/chrome.js';
import { esc, act, BAR } from '../ui/kit.js';

export const SECTIONS = [['units', 'Units'], ['setup', 'Setup'], ['diplomacy', 'Diplomacy'], ['dowries', 'Dowries'], ['council', 'Council'], ['houses', 'Houses']];

// ---- parts
const CARD = 'min-width:0;box-sizing:border-box;padding:12px 14px;border-radius:12px;background:#2b1f16;border:1px solid #5a4330';
const H2 = 'margin:0;font-size:22px;line-height:1.15';
const H3 = 'margin:0;font-size:19px;font-style:italic;font-weight:400;color:#c9a24c';
const TEXT = 'margin:0;font-size:16px;line-height:1.35';
const QUIET = `${TEXT};color:#b9a88a`;
const list = (items) => (items.length ? `<ul style="margin:6px 0 0;padding:0 0 0 18px;font-size:16px;line-height:1.35">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
const out = (text = 'not in this game') => `<span style="flex:none;font:600 13px ${BAR};padding:2px 9px;border-radius:99px;border:1px solid #8a7a62;color:#b9a88a">${esc(text)}</span>`;
const head = (title, chip = '', img = '') => `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">${img}<h2 style="${H2};flex:1 1 auto">${esc(title)}</h2>${chip}</div>`;
const grid = (cols, html, gap = 12) => `<div style="display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:${gap}px;align-items:start">${html}</div>`;
const facts = (rows) => `<dl style="margin:8px 0 0;display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 12px;font-size:16px;line-height:1.3">${rows.map(([k, v]) => `<dt style="font:500 15px ${BAR};color:#b9a88a">${esc(k)}</dt><dd style="margin:0">${esc(v)}</dd>`).join('')}</dl>`;
// A card picture; a tap shows it large.
const picture = (path, alt, style = 'width:100%') => `<button type="button" ${act('ui/set', { zoom: path, zoomAlt: alt })} aria-label="${esc(alt)}: show large" style="display:block;padding:0;border:0;background:none;line-height:0;${style}"><img src="assets/${path}-t.webp" alt="" loading="lazy" style="width:100%;height:auto;border-radius:8px;box-shadow:0 6px 14px rgba(0,0,0,.45)"></button>`;
const absent = (g, module, name) => (on(g, module) ? '' : `<p style="margin:0;padding:10px 14px;border-radius:10px;background:#3b2a1d;font-size:16px">This game plays without ${esc(name)}. Here is how it works in EPIC.</p>`);

// ---- sections: (ctx, rest of the address) -> html
const VIEW = {
  units: ({ game: g, narrow }) => grid(narrow ? 1 : 3, UNITS.map((u) => unitIn(g, u)).map((u) => `<section aria-label="${esc(u.name)}" style="${CARD};${u.inPlay ? '' : 'opacity:.72'}">
      ${head(u.name, u.inPlay ? '' : out(), u.house ? `<img src="${sigil(u.house)}" alt="${esc(houseName(u.house))}" style="width:28px;height:28px">` : '')}
      <p style="${QUIET};margin-top:2px">${esc(u.text)}</p>${facts(u.facts.map(([k, v]) => [k, v]))}${list(u.rules)}</section>`).join('')),

  setup: ({ game: g, narrow }) => `<p style="${QUIET}">For this line-up: ${esc(setupText(setupOf(g)))}. ${g.phase === 'gathering' ? 'It follows when you change the line-up.' : ''}</p>
    <ol style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px">${setupGuide(g).map((s, i) => `<li style="${CARD};display:flex;gap:${narrow ? 10 : 14}px">
      <span aria-hidden="true" style="flex:none;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#c9a24c;color:#211710;font:600 18px ${BAR}">${i + 1}</span>
      <div style="flex:1;min-width:0"><h2 style="${H2}">${esc(s.title)}</h2>${s.lines.map((t) => `<p style="${TEXT};margin-top:4px">${esc(t)}</p>`).join('')}
        ${s.list.map(([h, t]) => `<div style="display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-top:1px solid #4a3626"><img src="${sigil(h)}" alt="" style="width:28px;height:28px;flex:none"><p style="${TEXT}"><strong>${esc(houseName(h))}:</strong> ${esc(t)}</p></div>`).join('')}
        ${s.after.map((t) => `<p style="${TEXT};margin-top:4px">${esc(t)}</p>`).join('')}</div></li>`).join('')}</ol>`,

  diplomacy: ({ game: g, narrow }) => {
    const shield = (i) => `<span aria-hidden="true" style="flex:none;display:inline-flex;align-items:center;justify-content:center;width:26px;height:30px;font:700 14px ${BAR};color:${i ? '#211710' : '#eadfc8'};clip-path:polygon(0 0,100% 0,100% 55%,50% 100%,0 55%);background:${LEVEL_SHIELD[i]}">${i}</span>`;
    return `${absent(g, 'diplomacy', 'Diplomatic Levels')}
      ${grid(narrow ? 1 : 2, LEVEL_INFO.map((l, i) => `<section aria-label="${l.name}" style="${CARD}">${head(l.name, '', shield(i))}
        ${facts([['Bonus', l.bonus], ['Breaking it', i ? `${l.price} Power or Supply steps` : 'nothing to break'], ['How many', l.limit]])}${i > 1 ? `<p style="${QUIET};margin-top:6px">Everything a${i === 2 ? ' Truce' : 'n Alliance'} says, and:</p>` : ''}${list(on(g, 'diplomacy') ? levelRules(g, l) : l.rules.map((x) => (typeof x === 'string' ? x : x[0])))}</section>`).join(''))}
      <section aria-label="Changing a level" style="${CARD}">${head('Changing a level', on(g, 'anytime') ? out('this table: at any time') : '')}
        <div style="margin-top:4px">${LEVEL_MOVES.filter((m) => !on(g, 'diplomacy') || needed(g, m[2])).map(([a, b]) => `<p style="${TEXT};margin-top:6px"><strong>${esc(a)}:</strong> ${esc(b)}</p>`).join('')}</div></section>`;
  },

  dowries: ({ game: g, narrow }) => `${absent(g, 'marriage', 'marriages and dowries')}
    <p style="${QUIET}">At a marriage both houses hand over their dowry card, if they still have it. It gives the new holder a part of what the other house can do, for the rest of the game, whatever happens to the level.</p>
    ${grid(narrow ? 1 : 2, OFFICIAL_IDS.map((h) => {
      const fan = Object.keys(STANDS_FOR).find((x) => STANDS_FOR[x] === h);
      const house = isPlayer(g, h) ? h : isPlayer(g, fan) ? fan : null;               // whose card it is in this game
      const d = HOUSE_INFO[h].dowry, inPlay = house && hasExtra(g, house, 'dowry'), now = inPlay ? g.dowries[house] : null;
      return `<section aria-label="Dowry of ${esc(houseName(house || h))}" style="${CARD};display:flex;gap:12px;${inPlay ? '' : 'opacity:.72'}">${picture(`cards/dowry/dowry-${h}-f`, `Dowry card ${d.name}`, 'flex:none;width:92px;align-self:flex-start')}
        <div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:8px"><img src="${sigil(house || h)}" alt="" style="width:26px;height:26px"><span style="font:600 15px ${BAR};color:#ead08a">${esc(houseName(house || h))}</span></div>
          <h2 style="${H2};margin-top:4px">${esc(d.name)}</h2><p style="${TEXT};margin-top:4px">${esc(d.text)}</p>
          <p style="${QUIET};margin-top:6px;font-size:15px">${!inPlay ? 'Not in this game.' : now ? `Now with ${esc(houseName(now))}.` : `Still with ${esc(houseName(house))}.`}</p></div></section>`;
    }).join(''))}`,

  council: ({ game: g, narrow }) => `${absent(g, 'council', 'the Small Council')}
    <p style="${QUIET}">Seven seats, one per house at most. They are handed out anew with every Clash of Kings: each house bids one House card, and in order of its strength the houses choose a seat. In a Westeros phase without a bid, houses may swap seats for a House card instead.</p>
    ${grid(narrow ? 1 : 2, ROLES.map((r, i) => {
      const h = on(g, 'council') ? g.council[r.id] : null;
      return `<section aria-label="${esc(r.name)}" style="${CARD};display:flex;gap:12px">${picture(`cards/council/${i + 1}-${r.name.toLowerCase().replace(/ /g, '-')}`, r.name, 'flex:none;width:92px;align-self:flex-start')}
        <div style="flex:1;min-width:0"><h2 style="${H2}">${esc(r.name)}</h2><p style="${TEXT};margin-top:4px">${esc(ROLE_TEXT[r.id])}</p>
          ${h ? `<p style="display:flex;align-items:center;gap:8px;margin:8px 0 0;font:600 15px ${BAR};color:#ead08a"><img src="${sigil(h)}" alt="" style="width:26px;height:26px">${esc(houseName(h))}</p>` : on(g, 'council') ? `<p style="${QUIET};margin-top:6px;font-size:15px">Nobody holds this seat.</p>` : ''}</div></section>`;
    }).join(''))}`,

  houses: (ctx, rest) => {
    const { game: g, narrow } = ctx;
    const h = [rest, ctx.house, playersOf(g)[0]].find((x) => HOUSES.some((y) => y.id === x));
    const nav = `<nav aria-label="Houses" style="display:grid;grid-template-columns:repeat(${narrow ? 6 : 12},minmax(0,1fr));gap:6px">${HOUSES.map((x) => `<a href="#/glossary/houses/${x.id}" ${x.id === h ? 'aria-current="page"' : ''} aria-label="${esc(x.name)}" title="${esc(x.name)}" style="min-height:52px;display:flex;align-items:center;justify-content:center;border-radius:10px;${x.id === h ? 'border:2px solid #ead08a;background:rgba(201,162,76,.18)' : 'border:1px solid #4a3626'}"><img src="${sigil(x.id)}" alt="" style="width:36px;height:36px"></a>`).join('')}</nav>`;
    return nav + houseSheet(ctx, h);
  }
};

function houseSheet(ctx, h) {
  const { game: g, narrow } = ctx, info = infoOf(h), own = isOfficial(h);
  const plays = isPlayer(g, h), vassal = vassalsOf(g).includes(h), rival = rivalOf(h);
  const state = plays ? 'plays in this game' : vassal ? 'vassal in this game' : 'not in this game';
  const title = `<section style="${CARD};display:flex;align-items:center;gap:14px;border-top:5px solid ${HOUSES.find((x) => x.id === h).color}"><img src="${sigil(h)}" alt="" style="width:64px;height:64px;flex:none">
      <div style="flex:1;min-width:0"><h2 style="margin:0;font-size:28px;line-height:1.1">${esc(houseName(h))}</h2><p style="${QUIET}">Home: ${esc(info.home)}. ${rival ? `Shares its place on the board with ${esc(houseName(rival))}: only one of the two can play.` : ''}</p></div>${out(state)}</section>`;
  if (!own) return `${title}<section style="${CARD}"><p style="${TEXT}">A house of the first table, without printed cards of its own. It plays with the House cards of your table and, with dowries, with the dowry card of ${esc(houseName(STANDS_FOR[h]))}: ${esc(info.dowry.name)}. ${esc(info.dowry.text)}</p></section>`;
  // what this game leaves out is marked; for a house that doesn't play there is nothing to mark
  const off = (has) => (plays && !has ? out('off in this game') : '');
  const abilities = `<section aria-label="Abilities" style="${CARD}"><h3 style="${H3}">Abilities</h3>${info.abilities.map((a) => {
    const used = plays && a.once ? (g.used || {})[`${h}.${a.id}`] : null;
    return `<div style="padding:8px 0;border-top:1px solid #4a3626"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><strong style="flex:1 1 auto;font-size:18px">${esc(a.name)}</strong>${a.once ? out(used ? `used in round ${used}` : 'once per game') : ''}${off(hasAbility(g, h, a.id))}</div><p style="${TEXT};margin-top:2px">${esc(a.text)}</p></div>`;
  }).join('')}</section>`;
  const cardText = (name, path, has, texts) => `<section aria-label="${esc(name)}" style="${CARD};display:flex;gap:12px">${picture(path, name, 'flex:none;width:96px;align-self:flex-start')}<div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><h3 style="${H3};flex:1 1 auto">${esc(name)}</h3>${off(has)}</div>${texts.map((t) => `<p style="${TEXT};margin-top:4px">${esc(t)}</p>`).join('')}</div></section>`;
  const extras = [
    cardText(`House Tactic: ${info.tactic.name}`, `cards/housetactic/${h}`, hasExtra(g, h, 'tactic'), info.tactic.text),
    cardText(h === 'targaryen' ? 'Loyalty tokens' : 'House Objective', `cards/houseobjective/${h}`, h === 'targaryen' || hasExtra(g, h, 'objective'), [info.objective, ...(h === 'targaryen' ? [] : ['1 Victory Point in every round in which it is met.'])]),
    cardText(`Dowry: ${info.dowry.name}`, `cards/dowry/dowry-${h}-f`, hasExtra(g, h, 'dowry'), [info.dowry.text])].join('');
  const start = `<section aria-label="Start" style="${CARD}"><h3 style="${H3}">Start in EPIC</h3>${facts([['Units', info.units], ...(info.vassal ? [['As a vassal', info.vassal]] : []), ...TRACKS.map((t, i) => [t.name, h === 'targaryen' ? 'last' : `place ${info.tracks[i]}`])])}</section>`;
  const cards = (ctx.houseCards || {})[h] || [];
  const set = (id, note) => `<h3 style="${H3};margin-top:4px">Set ${id}<span style="font-size:15px;font-style:normal;color:#b9a88a"> ${note}</span></h3>${grid(narrow ? 3 : 7, cards.filter((c) => c.set === id).map((c) => `<figure style="margin:0;min-width:0">${picture(c.image, `${c.name}, strength ${c.strength}`)}<figcaption style="margin-top:4px;font:500 14px ${BAR};line-height:1.15">${esc(c.name)}</figcaption></figure>`).join(''), 10)}`;
  const deck = !cards.length ? '' : `<section aria-label="House cards" style="${CARD};display:flex;flex-direction:column;gap:8px"><div style="display:flex;align-items:center;gap:8px">${head('House cards', off(hasExtra(g, h, 'cards')))}</div>${set('A', 'in rounds 1 to 6')}${set('B', 'from round 7')}</section>`;
  return title + (narrow ? abilities + extras + start : grid(2, `<div style="display:flex;flex-direction:column;gap:12px;min-width:0">${abilities}${start}</div><div style="display:flex;flex-direction:column;gap:12px;min-width:0">${extras}</div>`)) + deck;
}

export function renderGlossary(ctx) {
  const g = ctx.game, narrow = ctx.narrow, [asked, rest] = ctx.path || [];
  const id = VIEW[asked] ? asked : 'units';
  const nav = `<nav aria-label="Glossary" style="display:flex;gap:${narrow ? 4 : 8}px;${narrow ? "" : "flex-wrap:wrap"}">${SECTIONS.map(([k, name]) => `<a href="#/glossary/${k}" ${k === id ? 'aria-current="page"' : ''} style="${narrow ? 'flex:1 1 auto;padding:0 2px;font-size:14px' : 'padding:0 18px;font-size:16px'};min-height:44px;display:flex;align-items:center;justify-content:center;border-radius:22px;text-decoration:none;font-family:${BAR};font-weight:600;${k === id ? 'background:#e8d7ae;color:#2a2017' : 'border:1px solid #5a4330;background:#2b1f16;color:#eadfc8'}">${name}</a>`).join('')}</nav>`;
  const zoom = ctx.ui.zoom ? `<div class="k-zoom" role="dialog" aria-modal="true" aria-label="${esc(ctx.ui.zoomAlt)}" ${act('ui/set', { zoom: null })} style="position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;background:rgba(15,9,5,.9)">
      <img src="assets/${esc(ctx.ui.zoom)}-z.webp" alt="${esc(ctx.ui.zoomAlt)}" style="max-width:100%;max-height:calc(100% - 68px);border-radius:12px"><button type="button" ${act('ui/set', { zoom: null })} style="min-height:48px;padding:0 24px;border-radius:12px;border:0;background:#c9a24c;color:#211710;font:600 17px ${BAR}">Close</button></div>` : '';
  const body = `<main class="k-main k-glossary" style="flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:12px 20px">${nav}${VIEW[id](ctx, rest)}</main>${zoom}`;
  if (g.phase !== 'gathering') return frame({ game: g, house: ctx.house, tab: 'glossary', body, noSeats: true });
  const back = `<a href="#/round" style="min-height:48px;display:flex;align-items:center;padding:0 18px;border-radius:12px;background:#c9a24c;color:#211710;text-decoration:none;font:600 16px ${BAR}">Back to the table</a>`;
  return `<div class="k-root" style="box-sizing:border-box;display:flex;flex-direction:column;background:#211710;color:#eadfc8;font-family:'EB Garamond',Georgia,serif;overflow:hidden">${header(g, null, { status: back, noUndo: true })}${body}</div>`;
}
