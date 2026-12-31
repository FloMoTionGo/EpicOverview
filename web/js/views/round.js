// The Round tab: one screen per step, built like the canvas boards "Round, <phase> <n>".
import { TRACK, TRACKS, LOAN_CARDS, LOAN_CONDITIONS, loanImage, STOCK, ORDER_TYPES, houseName, sigil } from '../core/data.js';
import { diplomaticBonus, loyalty, hostageIncome, levelsText, loansOf, bankLeft, victory, waysToWin, effectiveCastles, holder, abilitiesAt, houseTacticsAt, commander } from '../core/rules.js';
import { stepById, stepsOf, position } from '../core/steps.js';
import { on, setupOf, playersOf, vassalsOf, housesOf, roundsOf, isPlayer, hasExtra, hasAbility, withExtra } from '../core/setup.js';
import { HOUSE_INFO, infoOf } from '../core/houses.js';
import { undoable } from '../core/undo.js';
import { lawsPending, revealBlock, deckName, deckIds } from '../core/westeros.js';
import { stepFrame, stepCard, frame } from '../ui/chrome.js';
import { esc, act, BAR, focus, rules, para, cards, rows, options, substeps, stepper, banner, col, split, queue, footer } from '../ui/kit.js';

const cap = (t) => t[0].toUpperCase() + t.slice(1);
const cardImg = (c, size = 't') => `assets/${c.image}-${size}.webp`;

// ---- texts that depend on the rules in play (core/setup.js)
// need: a module id, '!id' when that module is off, or a function of the game. Nothing: always.
const needed = (g, need) => !need || (typeof need === 'function' ? need(g) : need[0] === '!' ? !on(g, need.slice(1)) : on(g, need));
// Rule lines [title, text, need] and list rows [houses, text, value, need]: those this game needs.
const only = (g, items) => items.filter((x) => needed(g, x[2]));
const onlyRows = (g, items) => items.filter((x) => needed(g, x[3]));
// Text pieces [text, need] joined to one text.
const words = (g, ...items) => items.filter((x) => typeof x === 'string' || needed(g, x[1])).map((x) => (typeof x === 'string' ? x : x[0])).join('');
const dragons = (g) => isPlayer(g, 'targaryen');
const vassals = (g) => vassalsOf(g).length > 0;
const modVassals = (g) => vassals(g) && setupOf(g).preset === 'mod';       // vassals as in Mother of Dragons, not EPIC
// Is the dowry card with this name in the game (whoever holds it now)?
const dowry = (name) => (g) => withExtra(g, 'dowry').some((h) => infoOf(h).dowry.name === name);
const MODULE_WORD = { objectives: 'Objective cards', tactics: 'Tactic cards', intrigue: 'Intrigue cards', gold: 'Gold' };

// Guidance per Westeros card, from EPIC p. 6–8. The printed card text is always shown as well.
// need: the card does nothing in a game without that module.
const GUIDE = {
  'New Information': { need: 'objectives', mode: 'turn', modeText: 'In Throne order at the table.', rules: [['At the table', 'Each house may pay any number of Power, then draws and discards that many Objectives.'], ['Objectives', 'Not tracked; a scored one only adds its VP.']] },
  'Shifting Ambitions': { need: 'objectives', mode: 'turn', modeText: 'First all at once, then in Throne order at the table.', sub: [['all', 'Choose 1 Objective'], ['all', 'Reveal them together'], ['turn', 'Each takes one, Throne order']], para: 'Each house chooses one Objective from its hand and all are revealed together. Then, in Throne order, each house takes one of them into its hand.', rules: [['At the table', 'Objectives are not tracked; a scored one only adds its VP.']] },
  'Thwarted Plans': { need: 'objectives', mode: 'all', modeText: 'At once.', rules: [['Victory Points', 'Each house with at least 2 scored Objectives loses 1 VP: change it on the Houses tab.']] },
  'The Burden of Power': { mode: 'one', modeText: 'The holder of the Iron Throne.', holder: 'throne', rules: [['Choice', 'The Throne holder picks, in order, any of New Information, Shifting Ambitions and Thwarted Plans.']] },
  'Mustering Troops': { mode: 'turn', modeText: 'In reverse Sword order at the table.', muster: 'every one of its areas with a Stronghold or a Castle: Stronghold 2 points, Castle 1', source: 'EPIC p. 7, base game mustering' },
  'Rally the Men': { mode: 'turn', modeText: 'In reverse Sword order at the table.', muster: 'every one of its areas with a Castle: 1 point each', source: 'EPIC p. 7, base game mustering' },
  'Prepare Tactics': { need: 'tactics', mode: 'all', modeText: 'Handled at the table.', rules: [['Discards', 'Pay 3 Power to shuffle your discarded Tactics back into your deck.'], ['New hand', 'Shuffle the Tactics in your hand into the deck and choose a new hand of three.']] },
  'Drought': { mode: 'turn', modeText: 'In Sword order at the table.', rules: [['Supply', 'Each house drops two steps on the Supply track and reconciles its armies.'], ['Supply tokens', 'May be discarded instead of steps.', 'gold'], ['Rivers', 'River borders are passable this round.']] },
  'Strategical Superiority': { mode: 'one', modeText: 'The holder of the Valyrian Steel Blade.', holder: 'blade', rules: [['Choice', 'The Blade holder picks, in order, any of Mustering Troops, Prepare Tactics and Drought.']] },
  'Clash of Kings': { mode: 'all', modeText: 'Handled at the table: secret bids, one track after another.', clash: true, source: 'EPIC p. 7–8, B16, B20' },
  'Secret Conspiracies': { need: 'intrigue', mode: 'all', modeText: 'Handled at the table.', rules: [['Intrigue', "Each house may pay up to 2 Power to draw that many Intrigue cards, up to its King's Court stars plus 1."], ['Masters of Intrigue', 'Its holder draws one more for free.', dowry('Masters of Intrigue')]] },
  'Storm in the Skies': { mode: 'all', modeText: 'For this round.', rules: [['Special orders', "Each house may place two special orders fewer than its King's Court stars allow."]] },
  'Dark Wings, Dark Words': { mode: 'one', modeText: 'The holder of the Messenger Raven.', holder: 'raven', rules: [['Choice', 'The Raven holder picks, in order, any of Clash of Kings, Secret Conspiracies and Storm in the Skies.']],
    choose: ['Clash of Kings', 'Secret Conspiracies', 'Storm in the Skies'] }
};

// New loans, after a tap on the Red button: the five Red cards. The printed rule draws one face down.
function redLoans(g, me) {
  const tiles = LOAN_CARDS.filter((l) => l.kind === 'red').map((l) => {
    const by = g.loans.held[l.id];
    const text = l.long[0].toUpperCase() + l.long.slice(1);
    return `<button type="button" ${act('loan/take', { house: me, kind: 'red', id: l.id })} ${by ? 'aria-disabled="true"' : ''} style="min-width:0;display:flex;flex-direction:column;gap:6px;padding:8px;text-align:left;border-radius:12px;color:#2a2017;background:rgba(255,255,255,.3);border:${by ? '1px dashed rgba(42,32,23,.35)' : '2px solid #8d2a22'}">`
      + `<img src="${loanImage(l.id)}" alt="" style="height:84px;width:auto;max-width:100%;align-self:flex-start;border-radius:8px;${by ? 'opacity:.4;filter:grayscale(.6)' : 'box-shadow:0 6px 14px rgba(0,0,0,.35)'}">`
      + `<span style="font:600 16px ${BAR};line-height:1.15">${esc(text)}${by ? `<span style="display:block;margin-top:2px;font-weight:500;font-size:14px;color:#5a4a36">held by ${esc(houseName(by))}</span>` : ''}</span></button>`;
  }).join('');
  return {
    body: col(focus(me, `${houseName(me)}: which Red loan?`, 'It pays 6 Gold. The penalty lasts until the loan is paid back.'),
      `<div class="k-redloans" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px">${tiles}</div>`),
    footer: footer([{ label: 'Draw one at random, as printed', kind: 'secondary', act: act('loan/take', { house: me, kind: 'red' }) },
      { label: 'Back', kind: 'secondary', act: act('ui/set', { redLoans: false }) }]),
    source: 'EPIC p. 11; choosing the card is a house rule', move: [me]
  };
}

function revealed(ctx, d) {
  const id = ctx.game.westeros.revealed[d];
  return id ? ctx.cardById[id] : null;
}

// The house holding a dominance token (Houses tab, Tracks), for the steps where it acts: "the Throne (Lannister)".
// Diplomacy 3 has a local called holder (the hostage's holder); it reads the token holder through this name
const holderOf = holder;
const named = (ctx, track, word) => {
  const h = holder(ctx.game, track);
  return h ? `${word} (${houseName(h)})` : word;
};

// Is a Westeros card with this name face up this round, or chosen through Dark Wings, Dark Words?
// (round-effect flags: Storm in the Skies, Drought)
function inEffect(ctx, name) {
  return on(ctx.game, 'westeros') && [1, 2, 3, 4].some((d) => (revealed(ctx, d) || {}).name === name || (ctx.game.westeros.chosen || []).includes(name));
}

// ---- Deck I–IV: each card is revealed on its own step ----
// Before the reveal a step shows nothing of the card: a face-down tile with Reveal sits where the card will be.
const CARD_H = 120;
const CARD_W = Math.round(CARD_H * 360 / 232);          // card pictures are 360 × 232
const DECK_SPLIT = `${CARD_W + 4}px minmax(0,1fr)`;

export const deckBack = (d) => (d === 5 ? 'assets/backs/targaryen.webp' : `assets/backs/westeros${d}.webp`);

function faceDownTile(ctx, d) {
  const why = revealBlock(ctx.game, d);
  const btn = why ? `<span style="max-width:90%;padding:4px 8px;border-radius:8px;background:rgba(20,13,8,.82);color:#ead08a;font:600 14px ${BAR};line-height:1.15;text-align:center">${esc(why)}</span>`
    : `<button type="button" ${act('westeros/reveal', { deck: d })} style="min-height:48px;padding:0 22px;border-radius:10px;border:0;background:#c9a24c;color:#211710;font:600 17px ${BAR};box-shadow:0 4px 12px rgba(0,0,0,.45)">Reveal</button>`;
  return `<figure style="margin:0;display:flex;flex-direction:column;gap:3px;min-width:0">`
    + `<div style="position:relative;height:${CARD_H}px;width:${CARD_W}px;max-width:100%">`
    + `<img src="${deckBack(d)}" alt="${cap(deckName(d))}, face down" style="display:block;height:100%;width:100%;border-radius:8px;box-shadow:0 6px 14px rgba(0,0,0,.35)">`
    + `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">${btn}</div></div>`
    + `<figcaption style="font:600 14px ${BAR};line-height:1.15">${cap(deckName(d))}<span style="display:block;font-weight:500;color:#66543d">face down</span></figcaption></figure>`;
}

// Master of Laws, on all four Deck steps: one line with the holder and what happened, Replace / Keep when it is due.
function lawsArea(ctx, d) {
  const g = ctx.game, w = g.westeros, laws = g.council.laws;
  if (!on(g, 'council') || d > 4) return '';
  const pending = lawsPending(g);
  const name = (deck) => (revealed(ctx, deck) || {}).name || 'the card';
  const text = !laws ? 'Nobody sits on Master of Laws: no replacements this round.'
    : w.lawsUsed !== null ? `Used on ${deckName(w.lawsUsed)}: ${(ctx.cardById[w.lawsOld] || {}).name || 'a card'} was replaced by ${name(w.lawsUsed)}. Once per round.`
    : pending ? `Decide now${w.shown < d ? `, before ${deckName(w.shown + 1)} is revealed` : ''}: replace ${name(w.shown)} (${deckName(w.shown)}) with the next card of that deck, or keep it.`
    : d > 3 ? 'Not used this round. It works on decks I to III only.'
    : w.laws[d] === 'keep' ? `Kept ${name(d)}.`
    : d > w.shown ? `Decides right after this card is revealed: replace it with the next card of ${deckName(d)}, or keep it.`
    : 'Not used on this card.';
  const b = `flex:none;min-height:44px;padding:0 16px;border-radius:10px;font:600 15px ${BAR}`;
  const btns = pending ? `<div role="group" aria-label="Master of Laws" style="display:flex;gap:6px;flex:none">`
    + `<button type="button" ${act('westeros/laws', { deck: w.shown, choice: 'replace' })} style="${b};border:0;background:#8d2a22;color:#fbe9cf">Replace</button>`
    + `<button type="button" ${act('westeros/laws', { deck: w.shown, choice: 'keep' })} style="${b};border:2px solid #2a2017;background:transparent;color:#2a2017">Keep</button></div>` : '';
  return `<div class="k-laws" style="flex:none;display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:10px;border:2px solid #8d2a22;background:rgba(141,42,34,.06)">`
    + (laws ? `<img src="${sigil(laws)}" alt="" style="width:28px;height:28px;flex:none">` : '')
    + `<span style="flex:1;min-width:0;font-size:15px;line-height:1.2"><strong>Master of Laws${laws ? ', ' + esc(houseName(laws)) : ''}.</strong> ${esc(text)}</span>${btns}</div>`;
}

const lawsMove = (ctx) => (lawsPending(ctx.game) ? [ctx.game.council.laws] : []);

function faceDown(ctx, d) {
  const body = split(faceDownTile(ctx, d), rules(only(ctx.game, [['Winter is Coming', 'The app shuffles that deck and draws again by itself.', () => d < 5],
    ['Loyalty tokens', 'Each area on the banner of the card gets one, then the text is resolved.', () => d === 5],
    ['Grand Maester', 'Once per round: the top of two decks, eyes only, on the Westeros tab.', (g) => d < 5 && on(g, 'council')]])), DECK_SPLIT);
  return { body, footer: lawsArea(ctx, d), cardsNow: '', source: 'EPIC p. 6–8', move: lawsMove(ctx) };
}

// Dark Wings, Dark Words: the Raven holder ticks what they choose. Clash of Kings means a bid this round, so no
// council swap; Storm in the Skies counts for Planning 2.
function chooser(ctx, events) {
  const chosen = ctx.game.westeros.chosen || [];
  const SUB = { 'Clash of Kings': on(ctx.game, 'council') ? 'a bid: no council swap this round' : 'a bid on all three tracks', 'Secret Conspiracies': 'Intrigue cards', 'Storm in the Skies': '2 special orders fewer' };
  return col(`<div style="font:600 14px ${BAR};color:#66543d">The Raven holder chose</div>`,
    options(events.map((e) => ({ label: e, sub: SUB[e], selected: chosen.includes(e), act: act('westeros/choose', { event: e, on: !chosen.includes(e) }) })), 3));
}

function deckStep(ctx, d) {
  const c = revealed(ctx, d), g = ctx.game;
  if (!c) return faceDown(ctx, d);
  const known = GUIDE[c.name];
  const gd = known || { mode: 'all', modeText: 'Resolve the card as printed.', rules: [] };
  const w = ctx.game.westeros;
  const old = w.laws[d] === 'replace' && w.lawsOld ? ctx.cardById[w.lawsOld] : null;
  const value = c.value != null ? `value ${c.value}` : 'no value';
  // the revealed card takes the face-down tile's place
  const card = cards([{ img: cardImg(c), label: c.name, sub: old ? `${value}, replaced ${old.name}` : value }], CARD_H);
  // the boards show the card picture with its printed text; the text is spelled out only for cards without a guide
  const text = known ? '' : `<p style="margin:0;font-size:15px;line-height:1.35;white-space:pre-line"><strong>As printed:</strong> ${esc(c.text)}</p>`;
  let right;
  if (gd.need && !on(g, gd.need)) {
    right = col(banner(`This game plays without ${MODULE_WORD[gd.need]}: the card does nothing.`), para('Go on with the next deck.'));
  } else if (gd.muster) {
    right = col(`<div style="padding:12px 16px;border-radius:12px;background:rgba(42,32,23,.07);border:2px solid #2d3a45"><div style="font-size:21px;font-weight:700;line-height:1.15">Mustering happens at the table</div>`
      + `<div style="font-size:16px;line-height:1.35;color:#4a3d2c;margin-top:4px">Each house musters in ${esc(gd.muster)}. Houses go in reverse Sword order. The app keeps no list of who has mustered.</div></div>`,
      rules([['Costs', words(g, 'Footman 1, Knight 2, Ship 1, Siege engine 2', [', Archer 2, Flagship 2', 'battles'], '; Footman to Knight or Siege engine 1.')], ['Supply', 'New units may not break your Supply track.'],
        [c.name === 'Rally the Men' ? 'No Castle' : 'No Castle or Stronghold', 'Nothing to muster: pass.'],
        ...only(g, [['Vassals', 'Their commander musters for them.', vassals]])]));
  } else if (gd.clash) {
    const seats = on(g, 'council');
    right = col(substeps([['all', 'Iron Throne bid', ''], ...(seats ? [['all', 'Small Council bid', '']] : []), ['all', 'Fiefdoms bid', ''], ['all', "King's Court bid", '']]),
      split(col(para(words(g, 'Each house bids in secret, then all bids are revealed together, one track after another.', [' After the Throne bid comes the Small Council bid: one House card from your hand plus any Power', 'council'], [' and Gold', (x) => seats && on(x, 'gold')], ['.', 'council'])),
        rules(only(g, [['Bids', on(g, 'gold') ? "Power and Gold count 1:1; everything bid is discarded. King's Landing adds 2 to the Throne bid." : "Everything bid is discarded. King's Landing adds 2 to the Throne bid."],
          ['Vassals', modVassals(g) ? 'Bid 0 and go to the end of the track.' : 'Bid 1 Power for every two Power icons in their areas, rounded up. A vassal that wins goes to second place.', vassals],
          ['Targaryen', "Stays last on every track and shares out its bid among the other houses' bids.", dragons]]))),
        rules(only(g, [['Small Council', `First all council cards go back to their owners' hands. Seats go by the House card's strength; ties by Power, then Throne order. The card sits on the seat and cannot fight. ${cap(count(playersOf(g).length))} houses, seven seats.`, 'council'],
          ['Hand of the King', 'Gains 2 Power when the title changes owner; wins bid ties against anyone without the Iron Throne.', 'council'], ['Track positions', 'Stay on the board; the app records only who holds the Iron Throne, the Blade and the Raven.']]))));
  } else if (gd.sub) {
    right = col(substeps(gd.sub.map(([m, t]) => [m, t, ''])), para(gd.para), rules(only(g, gd.rules)));
  } else {
    let items = gd.rules.length ? only(g, gd.rules) : [['At the table', 'Resolve the card as printed; the app records nothing here.']];
    if (c.name === 'Thwarted Plans') {
      // the only place the count of scored Objectives still shows: it comes from the Objectives step (E1)
      const twice = playersOf(g).filter((h) => g.houses[h].obj >= 2).map(houseName);
      items = [...items, ['Scored in the app', `${twice.length ? `2 or more: ${twice.join(', ')}` : 'No house has 2 or more'}. Check the scored cards on the table.`]];
    }
    right = col(text, rules(items), gd.choose ? chooser(ctx, gd.choose) : '');
  }
  // a card the Throne, Blade or Raven holder resolves: name that house and highlight it
  const chooserHouse = gd.holder ? holder(ctx.game, gd.holder) : null;
  if (chooserHouse) right = col(focus(chooserHouse, `${houseName(chooserHouse)} chooses`, `${houseName(chooserHouse)} holds the ${TRACK[gd.holder].name}.`), right);
  const source = gd.source || (known ? ['', 'EPIC p. 6–7', 'EPIC p. 7', 'EPIC p. 7–8'][d] : 'EPIC p. 6–8, card text');
  return { title: `${cap(deckName(d))}: ${c.name}`, mode: gd.mode, modeText: chooserHouse ? `${houseName(chooserHouse)} holds the ${TRACK[gd.holder].name}.` : gd.modeText,
    body: split(card, right, DECK_SPLIT), footer: lawsArea(ctx, d), source, move: [...lawsMove(ctx), ...(chooserHouse ? [chooserHouse] : [])] };
}

const count = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] || String(n);

// Cards whose timing falls on a step, [text, need]: shown as one line above the step's buttons.
const TRIGGERS = {
  W4: [['The North Remembers (mustering)', dowry('The North Remembers')], ['Fruits of the Reach (Supply losses)', dowry('Fruits of the Reach')]],
  W5: [['Claim to the Throne (Throne bid)', 'intrigue'], ['Blood of Kings (Throne bid)', dowry('Blood of Kings')], ["Master of Whispers (after the King's Court bid)", 'intrigue'], ['Chaos is a Ladder (after all bids)', 'intrigue'], ['Master Thief', 'intrigue']],
  W6: [['Fruits of the Reach (Supply losses)', dowry('Fruits of the Reach')]],
  W7: [['Hired Assassin; without a bid also Display of Power, Direct Confrontation', 'intrigue']],
  D1: [['Master Thief, Espionage Network', 'intrigue']],
  D3: [['Secure Hostages, Extract Information', 'intrigue']],
  P2: [['A Hidden Path', 'intrigue'], ['The Old Ways', dowry('The Old Ways')], ['Careful Planning, Advanced Planning', 'tactics'], ['Master of Ships (once per round; one sea army may hold 4 units)', 'council']],
  P3: [['Scout the Land, Information Leak', 'intrigue']],
  A1: [['Hit and Run Incursion, Support Allies (a raided Support becomes −1 Support), Maneuver Warfare', 'tactics']],
  A3: [['Foster Riots, Peaceful Takeover, Ties With the Lords', 'intrigue']],
  A4: [['Ties With the Lords', 'intrigue'], ['Master of Coin', 'council']],
  A5: [['Sellswords Company, A Better Offer', 'intrigue']]
};
const cardsAt = (g, step) => (TRIGGERS[step] || []).filter((x) => needed(g, x[1])).map((x) => x[0]).join(', ');
// The same for the battle guide, one line per kind of card.
const battleCards = (g) => [
  ['Intrigue: Timely Distraction, A Fiery Shipment, Everyone Has a Price, A Knife in the Back, Unveiling Secrets, Wildfire Trap.', 'intrigue'],
  ['Tactics: Offensive Maneuver, Conquering Plan, Press Forward, Strategic Attacks, Support Allies, Ambush Set Up, Manage Troops, Expand Control.', 'tactics'],
  [`Dowries: ${['Claim to the Throne', 'Knights of the Vale', 'Unbowed, Unbent, Unbroken', 'Lords of the Rivers'].filter((n) => dowry(n)(g)).join('; ')}.`, (x) => ['Claim to the Throne', 'Knights of the Vale', 'Unbowed, Unbent, Unbroken', 'Lords of the Rivers'].some((n) => dowry(n)(x))],
  [`House Tactics: ${houseTacticsAt(g, 'A2').map((x) => `${x.tactic.name} (${houseName(x.house)})`).join('; ')}.`, (x) => houseTacticsAt(x, 'A2').length > 0],
  ['Also Lord Commander of the Kingsguard.', 'council'], ['Also Janos Slynt.', 'mercs']
].filter((x) => needed(g, x[1])).map((x) => x[0]);

// ---- House abilities: a bar on every step where one matters; Show opens the list in place of the step.
function abilityBar(ctx, step) {
  const now = [...abilitiesAt(ctx.game, step).map((x) => ({ house: x.house, name: x.ability.name })), ...houseTacticsAt(ctx.game, step).map((x) => ({ house: x.house, name: `House Tactic ${x.tactic.name}` }))];
  if (!now.length) return '';
  const open = Boolean(ctx.ui.abilities);
  const houses = [...new Set(now.map((x) => x.house))];
  return `<div class="k-abilitybar" style="flex:none;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 6px 0 10px;border-radius:10px;background:rgba(42,32,23,.08)">`
    + houses.map((h) => `<img src="${sigil(h)}" alt="${esc(houseName(h))}" style="width:26px;height:26px;flex:none">`).join('')
    + `<span style="flex:1;min-width:0;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><strong>Houses now:</strong> ${esc(now.map((x) => x.name).join(', '))}</span>`
    + `<button type="button" aria-expanded="${open}" ${act('ui/set', { abilities: !open })} style="flex:none;min-height:44px;padding:0 14px;border-radius:10px;font:600 15px ${BAR};${open ? 'border:0;background:#2a2017;color:#e8d7ae' : 'border:1px solid rgba(42,32,23,.45);background:transparent;color:#2a2017'}">${open ? 'Back to the step' : 'Show'}</button></div>`;
}
// One ability: [sigil, name and text, the button of a once-per-game one]. Also on the house pages of the Glossary.
export function abilityRow(g, { house, ability, used }, { sigils = true } = {}) {
  const b = `flex:none;min-height:44px;padding:0 14px;border-radius:10px;font:600 15px ${BAR}`;
  const btn = !ability.once ? '' : used !== null && used !== undefined ? `<span style="flex:none;font:600 14px ${BAR};opacity:.75">used in round ${used}</span>`
    : used === null ? `<button type="button" ${act('ability/use', { house, ability: ability.id })} aria-label="${esc(`${houseName(house)} uses ${ability.name}`)}" style="${b};border:2px solid currentColor;background:transparent;color:inherit">Use it</button>` : '';
  return `<div class="k-abilityrow" style="display:flex;align-items:center;gap:12px;min-height:44px;padding:6px 0;border-top:1px solid rgba(120,95,60,.4)">${sigils ? `<img src="${sigil(house)}" alt="${esc(houseName(house))}" style="width:32px;height:32px;flex:none">` : ''}`
    + `<span style="flex:1;min-width:0;font-size:16px;line-height:1.3"><strong>${esc(ability.name)}${ability.once ? ' (once per game)' : ''}.</strong> ${esc(ability.text)}</span>${btn}</div>`;
}
function abilityList(ctx, step) {
  const g = ctx.game, mine = (x) => (x.house === ctx.house ? 0 : 1);
  const rowsNow = abilitiesAt(g, step).sort((a, b) => mine(a) - mine(b)).map((x) => abilityRow(g, x));
  const tactics = houseTacticsAt(g, step).sort((a, b) => mine(a) - mine(b)).map((x) => abilityRow(g, { house: x.house, ability: { name: `House Tactic: ${x.tactic.name}`, text: x.tactic.text.join(' ') } }));
  return `<div aria-label="House abilities at this step">${rowsNow.join('')}${tactics.join('')}</div>`;
}

// Deck IV bids in the words of the board "Round, Westeros 6" (card text in data/westeros.json).
const BID4 = {
  'Bands of Outlaws': { won: 'The highest bid gains 3 Gold.', lost: 'Lowest bid loses 1 Gold and 2 Supply steps; everyone else 1 Gold and 1 Supply step. Supply tokens may be discarded instead of steps.', done: 'The highest bidder takes 3 Gold at the table.' },
  'Flawless Strategy': { won: 'The highest bid may take any House card back into its hand.', lost: 'Lowest bid discards all its House cards with the highest strength; everyone else discards one House card at random.' },
  'Knights of the Seven Kingdoms': { won: 'The highest bid may replace up to two Footmen with Knights.', lost: 'Lowest bid replaces all its Knights with Footmen; everyone else replaces two Knights with Footmen.' },
  'Treachery and Deceit': { won: 'The highest bid moves to the top of any influence track.', lost: 'Lowest bid loses 2 positions on its highest influence track; everyone else discards 2 Power.' },
  'War Preparations': { won: 'The highest bid may muster at a Castle or Stronghold.', lost: 'Lowest bid destroys 2 of its units, at a Castle if possible; everyone else destroys 1.' },
  'Wavering Loyalties': { won: 'The highest bid puts Power from its reserve on 3 controlled areas.', lost: 'Lowest bid discards the Power from all its controlled areas; everyone else from 2 of them.' }
};

const STEP_RENDER = {
  W1: (ctx) => {
    const g = ctx.game, r7 = g.round === 7, wins = on(g, 'wins');
    const swap = withExtra(g, 'cards');                             // houses with EPIC House cards: set A, from round 7 set B
    const names = swap.length === playersOf(g).length ? 'Every house' : swap.map(houseName).join(', ');
    const notes = rules(only(g, [['A die reaches 4', "That house can win at the end of the round: Throne with King's Landing, Blade with the most castles, or Raven with the most Power.", 'wins'],
      ['Round 1', 'The whole Westeros phase is skipped.'],
      ['House cards', r7 ? 'Executed names of set A leave set B too. Hostages stay where they are.' : 'Set A is in play. At the start of round 7 it makes room for set B.', () => swap.length > 0],
      ['Round 7', 'Discard Varys and Janos Slynt; draw a free Mercenary card and apply it (ruling B7).', (x) => r7 && on(x, 'mercs')]]));
    const turn = para('Turn the die next to each influence track: one up if the same house still holds the token as last round, back to 1 if it changed hands.');
    return {
      body: split(col(r7 && swap.length ? focus(null, `${names}: change to House cards B`, 'Put all House cards of set A away, from hand and discard pile, and take set B into your hand.') : '', wins ? turn : r7 && swap.length ? '' : para('Nothing to do now: the House cards change in round 7.'), notes),
        col(rows(TRACKS.map((t) => { const h = holder(g, t.id); return [h ? [h] : [], `${t.name}: ${h ? houseName(h) : 'not recorded'}`, '']; }), 'Holding the tokens now'),
          wins ? banner('The dice live on the board; the app keeps no count of the rounds held.') : '')),
      footer: '', source: 'EPIC p. 4–6' };
  },

  // the decks stay on the table: EPIC decks I to IV, or the base game's three decks (and the expansion's fourth)
  WC: (ctx) => {
    const g = ctx.game, epic = ['epic', 'table'].includes(setupOf(g).preset);
    const checklist = epic ? [[[], 'Reveal the card of deck I and resolve it, then decks II, III and IV', '']]
      : onlyRows(g, [[[], 'Reveal the top card of decks I, II and III', ''], [[], 'Move the Wildling Threat token one space per wildling icon; at 12 the wildlings attack at once', ''], [[], 'Resolve the cards in order: deck I, II, III', ''],
        [['targaryen'], 'Then deck IV: 1 Loyalty token on each area on its banner, then its text', '', dragons]]);
    return { body: split(rows(checklist, 'Checklist'), rules(only(g, [
      ['Iron Bank', 'Before the cards: each house pays 1 Power per loan. For each Power it lacks, the Blade holder destroys one of its units. The loan cards move one space to the left; a new one comes in on the right.', (x) => !epic && dragons(x) && !on(x, 'loans')],
      ['Mustering', words(g, 'Stronghold 2 points, Castle 1. Footman 1, Ship 1, Knight 2, Siege engine 2', [', Archer 2, Flagship 2', 'battles'], '; Footman to Knight or Siege engine 1.')],
      ['Clash of Kings', 'One track after another: bid in secret, reveal, place. The Iron Throne holder decides ties. Record the new holders on the Houses tab.'],
      ['Wildling attack', 'All bid Power together against the strength on the track, then the card is resolved for the highest and the lowest bid.', () => !epic],
      ['Vassals', 'Bid 0 and go to the end of the tracks; muster only in their home area; take no part in wildling attacks. Their commander decides.', modVassals],
      ['Vassals', 'Bid 1 Power for every two Power icons in their areas, rounded up. A vassal that wins goes to second place.', (x) => vassals(x) && !modVassals(x)]]))),
      footer: '', source: epic ? 'EPIC p. 6–8' : dragons(g) || vassals(g) ? 'Base game p. 7–11, Mother of Dragons p. 7–9' : 'Base game p. 7–11' };
  },

  W3: (ctx) => deckStep(ctx, 1),
  W4: (ctx) => deckStep(ctx, 2),
  W5: (ctx) => deckStep(ctx, 3),

  W6: (ctx) => {
    const g = ctx.game, c = revealed(ctx, 4);
    if (!c) return faceDown(ctx, 4);
    const vals = [1, 2, 3].map((d) => (revealed(ctx, d) || {}).value ?? 0);
    const target = vals.reduce((a, b) => a + b, 0);
    const res = ctx.game.westeros.deck4;
    const card = cards([{ img: cardImg(c), label: c.name, sub: c.bid ? `ties in ${c.bid.tiebreak}` : 'event' }], CARD_H);
    if (!c.bid) {
      return { title: `Deck IV: ${c.name}`, mode: 'all', modeText: 'Resolve the event as printed.',
        body: split(card, col(`<p style="margin:0;font-size:16px;line-height:1.35;white-space:pre-line">${esc(c.text)}</p>`, banner('Handled at the table; the app records nothing here.')), DECK_SPLIT),
        footer: lawsArea(ctx, 4), source: 'Deck IV card, EPIC p. 7', move: lawsMove(ctx) };
    }
    const t4 = BID4[c.name] || { won: `The highest bid ${c.bid.won}`, lost: `Lowest bid ${c.bid.lowest} Everyone else: ${c.bid.others}` };
    const total = ctx.ui.bidTotal;
    const result = total == null ? res : total >= target ? 'won' : 'lost';
    const line = total == null ? (res ? `Recorded: ${res}.` : '')
      : result === 'won' ? `${total} against a round target of ${target}: won. ${t4.done || 'The highest bidder resolves it at the table.'}`
      : `${total} against a round target of ${target}: lost. The lowest bid and everyone else take their lines at the table.`;
    // board layout, except A Calculated Risk sits under the total so nothing is cut off at 1180×820;
    // the round target shows here only, where a bid card needs it
    const body = split(col(card, rules([['Won', t4.won], ['Lost', t4.lost]])),
      col(banner(`Round target ${target} (${vals.join(' + ')})`), stepper('Total of all bids', total ?? 0, act('ui/add', { bidTotal: -1 }), act('ui/add', { bidTotal: 1 })), line ? banner(line, result === 'won' ? 'good' : 'bad') : '',
        rules(only(g, [['A Calculated Risk', 'Its lowest bidder suffers nothing; the next lowest takes the lowest line.', 'intrigue'], ['Vassals', 'Take no part in the bid.', vassals],
          ['No Gold in this game', 'Only the Supply steps of this card count.', (x) => c.name === 'Bands of Outlaws' && !on(x, 'gold')]]))));
    return { title: `Deck IV: ${c.name}`, mode: 'all', modeText: 'Everyone bids in secret against the round target.', body,
      footer: lawsArea(ctx, 4) + footer([{ label: 'Done', kind: 'primary', disabled: total == null && !res, act: act('deck4/done', { result: result || 'lost', total: total ?? undefined, target }) }]),
      source: 'Deck IV card, EPIC p. 7', move: lawsMove(ctx) };
  },

  WT: (ctx) => {
    const c = revealed(ctx, 5);
    if (!c) return faceDown(ctx, 5);
    return { title: `Targaryen deck: ${c.name}`,
      body: split(cards([{ img: cardImg(c), label: c.name, sub: 'Targaryen deck' }], CARD_H),
        col(focus('targaryen', 'Targaryen resolves it', 'Loyalty tokens and Power stay on the table.'), `<p style="margin:0;font-size:16px;line-height:1.35;white-space:pre-line">${esc(c.text)}</p>`), DECK_SPLIT),
      footer: '', source: 'Card text, Mother of Dragons p. 7–8, EPIC p. 20', move: ['targaryen'] };
  },

  W7: (ctx) => {
    // only in a round without a bid on the influence tracks; Next and Previous skip it otherwise
    const c3 = revealed(ctx, 3);
    const bid = Boolean(ctx.game.westeros.trackBid);
    const why = !on(ctx.game, 'westeros') ? 'Only in a round without a bid on the influence tracks.' : bid ? 'No council swap this round: there was a bid on the influence tracks.' : !c3 ? 'Deck III is not revealed yet.'
      : c3.name === 'Dark Wings, Dark Words' ? 'No bid this round: the Raven holder did not choose Clash of Kings. Houses with a seat may swap now.'
      : 'No bid this round: houses with a seat may swap now.';
    return { body: col(banner(why, bid ? 'dark' : 'good'),
      para('In a round without a bid on the influence tracks, each house with a seat may swap a House card from its hand with its card on the Small Council.'),
      rules(only(ctx.game, [['No seat', 'Nothing to swap.'], ['End of every Westeros phase', 'Hired Assassin can be played now. In a round without a bid also Display of Power and Direct Confrontation.', 'intrigue']]))),
      footer: '', source: 'EPIC p. 8, Intrigue cards' };
  },

  D1: (ctx) => {
    const g = ctx.game, h = g.council.whispers, seat = on(g, 'council') && on(g, 'intrigue');
    const ravens = rules([['Ravens, all phase', "Each house may send messages: one per King's Court star, at least 1, at most 10 words. Announce every sending."],
      ['Throne, Blade, Raven', `Once per round: the ${named(ctx, 'throne', 'Throne')} protects 1 message, the ${named(ctx, 'blade', 'Blade')} destroys 1, the ${named(ctx, 'raven', 'Raven')} reads 1 and passes it on.`],
      ['Trades', 'Only in this phase can both sides hand over at the same time.']]);
    if (!seat) return { mode: 'all', body: split(col(focus(null, 'The ravens may fly', 'From now to the end of the Diplomacy phase.'), para('Round 1 has no Diplomacy phase.')), ravens), footer: '', source: 'EPIC p. 8–9' };
    return { modeText: h ? `${houseName(h)} sits on Master of Whispers (Small Council).` : 'Nobody sits on Master of Whispers.',
      body: split(col(h ? focus(h, houseName(h), 'Draw 2 Intrigue cards, keep 1, discard 1.') : banner('Nobody sits on Master of Whispers this round.'), para('Round 1 has no Diplomacy phase.')), on(g, 'diplomacy') ? ravens : ''),
      footer: '', source: 'EPIC p. 8–9', move: h ? [h] : [] };
  },

  D2: (ctx) => {
    const g = ctx.game;
    const held = on(g, 'hostages');
    const GRID = `display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1.9fr) 52px ${held ? 'minmax(0,1.9fr) 52px' : ''};gap:8px;align-items:center`;
    const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
    const head = `<div role="row" class="k-d2row" style="${GRID};min-height:26px;font:600 13px ${BAR};color:#66543d"><span role="columnheader" class="k-d2house">House</span><span role="columnheader">Diplomatic levels</span><span role="columnheader" style="text-align:center">Bonus</span>${held ? '<span role="columnheader">Hostages</span><span role="columnheader" style="text-align:center">Total</span>' : ''}</div>`;
    const lines = playersOf(g).map((h) => {
      const b = diplomaticBonus(g, h), hi = hostageIncome(g, h), t = b + hi.value;
      return `<div role="row" class="k-d2row" style="${GRID};min-height:22px;border-top:1px solid rgba(42,32,23,.15);font-size:14px;line-height:1.1">`
        + `<span role="cell" style="display:flex;align-items:center;gap:6px;min-width:0"><img src="${sigil(h)}" alt="${esc(houseName(h))}" title="${esc(houseName(h))}" style="width:20px;height:20px;flex:none"><span class="k-d2name" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(houseName(h))}</span></span>`
        + `<span role="cell" class="k-wrap" style="color:#4a3d2c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(levelsText(g, h) + (loyalty(g, h) ? ', Loyalty 1' : ''))}</span>`
        + `<span role="cell" style="text-align:center;font:600 16px ${BAR}">+${b}</span>`
        + (held ? `<span role="cell" class="k-wrap" style="color:#4a3d2c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${hi.value || hi.text ? esc(`${sign(hi.value)} ${hi.text}`) : '–'}</span>`
        + `<span role="cell" style="text-align:center;font:600 17px ${BAR};color:#8d2a22">${t ? sign(t) : '0'}</span>` : '') + '</div>';
    }).join('');
    const table = `<div style="display:flex;flex-direction:column;min-width:0"><div role="table" aria-label="Power this phase per house" style="display:flex;flex-direction:column">${head}${lines}</div>`
      + `<p style="margin:3px 0 0;font:500 13px ${BAR};color:#66543d">Live from the Relations tab: a level${held ? ' or hostage' : ''} changed there before Next step updates this table at once.</p></div>`;
    return { body: split(table, rules(only(g, [['Diplomatic bonus', '1 Power per Truce, 3 per Alliance, 5 per Dynasty.'], ['Loyalty', 'Stark and each of its allies: 1 more.', (x) => hasAbility(x, 'stark', 'loyalty')],
      ['Hostages', "The holder gains 1 Power per hostage; the card's owner loses 1.", 'hostages'],
      ['This Was Not the Deal', 'Before the income: kill a hostage; its holder loses 3 Power, you gain 2 if it was your card.', (x) => on(x, 'hostages') && on(x, 'intrigue')], ['Alliance or Dynasty', "Partners can't hold each other's hostages; the card goes back free.", 'hostages'],
      ['Power', 'Not tracked: take it from the bank.']])), 'minmax(0,1fr) 290px'),
      footer: '', source: 'EPIC p. 9' };
  },

  D3: (ctx) => {
    // as on the board "Round, Diplomacy 3": one hostage at a time; the others are listed until their turn
    const g = ctx.game;
    const done = g.records.D3 || {};
    const open = g.hostages.filter((x) => !done[x.id]);
    if (!open.length) {
      const text = g.hostages.length || Object.keys(done).length ? 'Every hostage has been dealt with this round.' : 'No house holds a hostage: nothing to execute.';
      return { body: col(banner(text, 'good')), footer: '', source: 'EPIC p. 9' };
    }
    const sel = open.find((x) => x.id === ctx.ui.execId) || open[0];
    const f = ctx.ui.favour ?? 0, a = ctx.ui.against ?? 0;
    const holder = houseName(sel.holder), owner = houseName(sel.owner);
    const throne = holderOf(ctx.game, 'throne');
    const tieWho = throne ? `${houseName(throne)}, holder of the Iron Throne,` : 'the Iron Throne holder';
    const who = ctx.house === sel.holder ? `You hold a ${owner} House card.` : `${holder} holds a ${owner} House card.`;
    const others = open.filter((x) => x.id !== sel.id).map((x) => `<div style="font-size:15px;line-height:1.3"><button type="button" ${act('ui/set', { execId: x.id, favour: 0, against: 0 })} title="Resolve this one first" style="padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline dotted;text-underline-offset:3px">${esc(houseName(x.holder))}:</button> Also holds a hostage (a ${esc(houseName(x.owner))} card) and may execute it in turn.</div>`);
    const result = f === 0 && a === 0 ? '' : f > a ? banner(`Executed: the card leaves the game. ${holder} may swap places with ${owner} on one influence track.`, 'good')
      : f < a ? banner('Spared: the hostage stays where it is.', 'dark') : banner(`Tie: ${tieWho} decides.`, 'dark');
    const notes = `<div style="display:flex;flex-direction:column;gap:5px">${others.join('')}<div style="font-size:15px;line-height:1.3"><strong>Tie:</strong> ${esc(tieWho[0].toUpperCase() + tieWho.slice(1))} decides.</div></div>`;
    return {
      body: split(col(focus(sel.holder, `${holder} executes the ${owner} card`, `${who} Everyone bid Power and Gold in secret, without saying for or against; the bids are revealed.`), notes),
        col(stepper('In favour', f, act('ui/add', { favour: -1 }), act('ui/add', { favour: 1 })), stepper('Against', a, act('ui/add', { against: -1 }), act('ui/add', { against: 1 })), result)),
      // only an execution changes anything; a spared or kept hostage just stays (Next step moves on)
      footer: footer([{ label: 'Executed', kind: 'danger', disabled: a > f, act: a > f ? '' : act('hostage/execute', { id: sel.id, result: 'executed', favour: f, against: a }) }]),
      source: 'EPIC p. 9', move: [sel.holder]
    };
  },

  DL: (ctx) => ({ body: split(col(focus(null, 'Talk, then record it on the Relations tab', 'Each pair may change its level by one step this round.'), para('Every option there shows its cost, or why it is not possible.')),
      rules(only(ctx.game, [['Raise', "Both agree. Each pays Power equal to the areas between their closest castles, minus their King's Court stars."], ['Lower', 'Free. Either house decides alone.'],
        ['Break', 'Back to War at once. The house that breaks pays 3 for a Truce, 5 for an Alliance, 8 for a Dynasty, in Power or Supply steps.'],
        ['Limits', 'At most 3 friendly levels: up to 2 Alliances, or 1 Dynasty and then no Alliance.'], ['Marriage', 'One ring per house and game: raises the level by one step for free.', 'marriage']]))),
    footer: footer([{ label: 'Open the Relations tab', kind: 'primary', href: '#/relations' }]), source: 'EPIC p. 9–11' }),

  D5: (ctx) => {
    const g = ctx.game;
    const rec = g.records.D5 || {};
    // interest is owed for each Gold loan (EPIC p. 11); one choice per loan
    const goldOf = (h) => loansOf(g, h).filter((l) => l.kind === 'gold');
    const goldHolders = playersOf(g).filter((h) => goldOf(h).length);
    const paid = (h, l, n) => rec[`${h}#${l.id}`] || (n === 1 ? rec[h] : undefined);
    const owes = (h) => goldOf(h).some((l, i, all) => !paid(h, l, all.length));
    const reds = playersOf(g).flatMap((h) => loansOf(g, h).filter((l) => l.kind === 'red').map((l) => [[h], `Red loan: no interest, ${l.penalty === 'vp' ? `${l.long} while open` : l.long}`, '–']));
    const blocks = goldHolders.map((h) => {
      const mine = goldOf(h), n = mine.length;
      const done = mine.map((l) => paid(h, l, n));
      const said = done.filter(Boolean).map((v) => (v === 'gold' ? '1 Gold' : 'lost a Footman'));
      const text = said.length === n ? `Paid: ${said.join(', ')}.` : n > 1 ? 'For each loan: pay 1 Gold, or lose a Footman on the board.' : 'Pay 1 Gold, or lose a Footman on the board.';
      return col(focus(h, `${houseName(h)}: ${n} Gold loan${n > 1 ? 's' : ''}`, text),
        ...mine.map((l, i) => options([{ label: n > 1 ? `Loan ${i + 1}: pay 1 Gold` : 'Pay 1 Gold', selected: done[i] === 'gold', act: act('loan/interest', { house: h, loan: l.id, choice: 'gold' }) },
          { label: 'Lose a Footman', sub: 'Braavos controller picks which', selected: done[i] === 'footman', act: act('loan/interest', { house: h, loan: l.id, choice: 'footman' }) }])));
    });
    return { body: split(col(...(blocks.length ? blocks : [banner('Nobody holds a Gold loan: no interest this round.', 'good')])),
      col(reds.length ? rows(reds, 'No interest for Red loans') : para('No Red loans are open.'),
        rules([['Braavos still neutral', 'The loan holder picks the Footman.'], ['No Footman on the board', 'Another unit instead.']]))),
      footer: '', source: 'EPIC p. 11', move: goldHolders.filter(owes) };
  },

  D6: (ctx) => {
    const g = ctx.game, me = ctx.house;
    const rec = g.records.D6 || {};
    const label = { gold: 'took Gold', red: 'took Red', pass: 'passed', payback: 'paid back' };
    const states = Object.fromEntries(playersOf(g).map((h) => [h, rec[h] ? ['done', label[rec[h]] || rec[h]] : ['wait', 'waiting']]));
    if (me && !rec[me]) states[me] = ['you', 'you'];
    const mine = me ? loansOf(g, me) : [];
    const bank = bankLeft(g);
    const meText = !me ? 'Choose the house this device plays to act here.'
      : `${mine.length ? `You hold ${mine.length} loan${mine.length > 1 ? 's' : ''}. ` : ''}${mine.length ? 'Pay back or take another one.' : 'Take a loan or pass.'}`;
    const buttons = me ? [
      { label: 'Take a Gold loan', kind: 'primary', act: act('loan/take', { house: me, kind: 'gold' }), disabled: !bank.gold.length },
      { label: 'Take a Red loan…', kind: 'danger', act: act('ui/set', { redLoans: true }), disabled: !bank.red.length },
      { label: 'Pass', kind: 'secondary', act: act('record/set', { step: g.step, house: me, value: 'pass', label: 'no new loan', kind: 'loans' }) }
    ] : [{ label: 'Choose your house', kind: 'primary', href: '#/choose' }];
    if (me && ctx.ui.redLoans && bank.red.length) return redLoans(g, me);
    // the Gold loans are all alike: one button for them, one for each Red card
    const back = mine.filter((l, i) => l.kind === 'red' || mine.findIndex((x) => x.kind === 'gold') === i);
    const payBack = back.length ? options(back.map((l) => ({ label: `Pay back ${l.kind === 'gold' ? 'a Gold loan' : 'the Red loan'}`, sub: `6 Gold${l.kind === 'red' ? `; ends: ${l.long}` : ''}`, act: act('loan/payback', { house: me, id: l.id }) }))) : '';
    return {
      queue: queue(playersOf(g), states, 'Who has decided'),
      body: split(col(me ? focus(me, `Your turn, ${houseName(me)}?`, meText) : banner(meText), payBack),
        rules([['A loan', words(g, 'Pays 6 Gold', [' (the Master of Coin gets 1 more)', 'council'], '; 6 Gold pays it back.')], ['One loan for each you meet', `${LOAN_CONDITIONS.join(', ')}.`],
          ['Red loans', 'Five different cards, each with its own penalty until it is paid back.'], ['Bank', `${bank.gold.length} Gold and ${bank.red.length} Red loans left.`]])),
      footer: footer(buttons), source: 'EPIC p. 11', move: me && !rec[me] ? [me] : []
    };
  },

  // Each vassal gets a commander for this round. The app keeps who it is; the vassal's orders stay on the board.
  P0: (ctx) => {
    const g = ctx.game, mod = modVassals(g);
    const pick = (v) => `<div class="k-vassalrow" style="display:flex;align-items:center;gap:10px;min-height:52px;border-top:1px solid rgba(42,32,23,.15)"><img src="${sigil(v)}" alt="" style="width:32px;height:32px;flex:none">
      <span style="flex:none;width:96px;font-size:17px;font-weight:600">${esc(houseName(v))}</span><span role="group" aria-label="Who commands ${esc(houseName(v))}" style="flex:1;display:flex;flex-wrap:wrap;gap:4px">${playersOf(g).map((h) => {
      const mine = commander(g, v) === h;
      return `<button type="button" aria-pressed="${mine}" ${act('vassal/command', { vassal: v, house: mine ? null : h })} aria-label="${esc(houseName(h))}" title="${esc(houseName(h))}" style="width:44px;height:44px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:10px;${mine ? 'border:3px solid #8d2a22;background:rgba(141,42,34,.12)' : 'border:1px solid rgba(42,32,23,.35);background:rgba(255,255,255,.3)'}"><img src="${sigil(h)}" alt="" style="width:30px;height:30px"></button>`;
    }).join('')}</span></div>`;
    return { body: split(`<div>${vassalsOf(g).map(pick).join('')}</div>`, rules(only(g, [
      ['Choosing', 'In Throne order, a house takes a vassal or passes. The last house takes every vassal that is left.'],
      ['Until', 'The start of the next Planning phase.'],
      ['Orders', mod ? 'Up to 2 of its 4 vassal order tokens, placed after the houses. The Raven cannot swap them.' : "2 orders. For each star on the King's Court track one of them may be a special order, or there is 1 more order."],
      ['Battles', mod ? 'The commander shuffles the common deck of vassal House cards, draws 3 and plays 1. The vassal wins: its commander gains 1 Power.' : 'The vassal uses its own House cards. The commander decides.'],
      ['Tokens', mod ? 'No Power. A vassal that leaves a land area empty still puts a Power token there.' : 'No Power, Gold or Supply tokens. A vassal that leaves an area empty still puts a Power token there.'],
      ['The commander', "Can't enter areas of the own vassals.", () => mod],
      ['Diplomacy', 'Vassals have no Diplomatic Levels and no marriages.', 'diplomacy']]))),
      footer: '', source: mod ? 'Mother of Dragons p. 5–7' : 'EPIC p. 19, Mother of Dragons p. 5' };
  },

  P1: (ctx) => {
    // as on the board "Round, Planning 1": tap a type to select it, then Ban
    const b = ctx.game.bannedOrder;
    const pick = ctx.ui.banPick || b;
    const btn = pick && pick !== b ? { label: `Ban ${pick}`, kind: 'primary', act: act('order/ban', { order: pick }) }
      : b ? { label: `${b} is banned`, kind: 'primary', disabled: true } : { label: 'Ban an order type', kind: 'primary', disabled: true };
    const blade = holder(ctx.game, 'blade');
    return { modeText: blade ? `${houseName(blade)} holds the Valyrian Steel Blade.` : undefined, move: blade && !b ? [blade] : [],
      body: split(col(focus(blade, blade ? `${houseName(blade)} picks` : 'The Blade holder picks', 'One order type that no house may put on its Tactic card this round. Whoever holds the Blade taps it on their device.'),
      rules([['Still on the board', "The banned type can be used as a normal order; only Tactic cards can't take it."], ['The Blade holder', 'Needs no order on its own Tactic card.']])),
      options(ORDER_TYPES.map((o) => ({ label: o, sub: o === b ? 'banned this round' : o === pick ? 'selected' : '', selected: o === pick, act: act('ui/set', { banPick: o }) })))),
      footer: footer([btn]), source: 'EPIC p. 12' };
  },

  P2: (ctx) => {
    const g = ctx.game, tactic = on(g, 'tactics');
    const SPECIAL = [['March +1', 'The attacker gets +1 combat strength in a battle started by this order.'],
      ['Defense +2', words(g, 'The defender of this area gets +2.', [' In a siege at a Stronghold it adds 2 towers instead of 1.', 'battles'])],
      ['Support +1', "Adds +1 on top of the supporting units' strength."],
      ['Raid', words(g, 'Works as a normal Raid, or removes an adjacent Defense order.', [' Or it steals 1 Gold or 1 Supply token from the raided house, and then does nothing else.', 'gold'])],
      ['Consolidate Power', 'Works as a normal Consolidate Power, or musters in its own area if that area has a Castle or Stronghold (base game).'],
      ...only(g, [['Iron Bank', 'A sea order: take one loan instead of Power.', (x) => dragons(x) && !on(x, 'loans')]])];
    const sp = SPECIAL.map(([a, b]) => `<div style="display:grid;grid-template-columns:150px minmax(0,1fr);gap:10px;align-items:baseline;padding:5px 0;border-top:1px solid rgba(42,32,23,.15)"><span style="font:600 16px ${BAR}">★ ${esc(a)}</span><span style="font-size:15px;line-height:1.25">${esc(b)}</span></div>`).join('');
    const banned = ctx.game.bannedOrder ? `Banned this round: ${ctx.game.bannedOrder}.` : 'Nothing is banned this round.';
    return { body: split(col(`<div style="padding:10px 14px;border-radius:12px;background:rgba(42,32,23,.06);border:1px solid rgba(42,32,23,.3)"><div style="font-size:21px;font-weight:700;line-height:1.15">Place orders face down</div><div style="font-size:16px;line-height:1.3;color:#4a3d2c">${tactic ? 'Plus one Tactic card from your hand, face down, with an order token on it. Handled at the table.' : 'One in each area with units of yours. Handled at the table.'}</div></div>`,
      rules(only(g, [['Special orders', inEffect(ctx, 'Storm in the Skies') ? "As many as your King's Court stars allow, minus 2: Storm in the Skies is face up this round." : words(g, "As many as your King's Court stars allow", ['; Storm in the Skies: 2 fewer', 'westeros'], '.')], ['Master of Ships', 'May use a normal sea order as the special one.', 'council'], ['Tactic card', `Its order must match the card's icon or it does nothing. ${banned}`, 'tactics'],
        ['Vassals', 'After the houses, each commander places the orders of its vassals.', vassals]]))),
      `<div style="display:flex;flex-direction:column;min-width:0"><div style="font:600 14px ${BAR};color:#66543d;margin-bottom:2px">What the special orders do</div>${sp}</div>`, '330px minmax(0,1fr)'),
      footer: '', source: tactic ? 'Base game p. 22, EPIC p. 12' : 'Base game p. 12, 22' };
  },

  P3: (ctx) => (on(ctx.game, 'tactics') ? { body: split(focus(null, 'Flip all orders and Tactic cards', 'Then the immediate Tactic effects follow in Sword order.'),
    rules([['Order does not match the Tactic', 'The Tactic has no effect.'], ['The Blade holder', 'Its Tactic works without an order.'], ['Orders', 'Stay on the board; the app does not record them.']])),
    footer: '', source: 'EPIC p. 12' }
    : { body: split(focus(null, 'Flip all orders', 'Everyone at the same time.'), rules([['Orders', 'Stay on the board; the app does not record them.'], ['Next', 'The holder of the Messenger Raven may still change one.']])), footer: '', source: 'Base game p. 13' }),

  P4: () => ({ body: split(focus(null, 'Resolve immediate Tactic effects', 'In Sword order, each house with an immediate effect on its revealed Tactic card resolves it.'),
    rules([['Ongoing effects', 'Last the whole round; once-per-round options can be used later.'], ['End of the Action phase', 'Revealed Tactics are discarded; everyone draws back to 3.']])),
    footer: '', source: 'EPIC p. 12' }),

  P5: (ctx) => {
    const g = ctx.game, used = g.westeros.peeks.raven, app = on(g, 'westeros');
    const wild = ['base', 'mod'].includes(setupOf(g).preset) ? 'the Wildling deck' : 'deck IV';      // where the Raven looks when the cards are on the table
    const peeking = ctx.ui.peek === 'raven';
    const top = g.westeros.decks[4].draw[0];
    const topCard = top ? ctx.cardById[top] : null;
    const right = !app ? rules(only(g, [['Look at the top card', `Of ${wild}, at the table: put it back on top or under the deck.`], ['Vassals', 'Their orders cannot be swapped.', modVassals], ['Afterwards', 'Remove Sea orders that sit on land areas.', (x) => setupOf(x).preset !== 'base'],
      ['Raided by Maneuver Warfare', 'No Raven this round.', 'tactics']]))
      : peeking && topCard
      ? col(`<div style="padding:10px 12px;border-radius:12px;background:#2b1f16;color:#eadfc8;display:flex;gap:12px;align-items:center"><img src="${cardImg(topCard)}" alt="${esc(topCard.name)}" style="height:110px;border-radius:8px"><div><div style="font:600 14px ${BAR};color:#ead08a">Eyes only: top of deck IV</div><div style="font-size:18px;font-weight:700">${esc(topCard.name)}</div></div></div>`,
        options([{ label: 'Keep on top', act: act('westeros/raven', { choice: 'keep' }) }, { label: 'Put at the bottom', act: act('westeros/raven', { choice: 'bottom' }) }]))
      : col(banner(used ? 'The Raven was used this round.' : 'Eyes only: the card opens only on the device that tapped Look, behind a curtain. Every other device shows which house is looking.'),
        options([{ label: 'Keep on top', disabled: true }, { label: 'Put at the bottom', disabled: true }]));
    const raven = holder(g, 'raven');
    const swapped = (g.records.P5 || {})[raven || ctx.house] === 'swap';
    return { modeText: raven ? `${houseName(raven)} holds the Messenger Raven.` : undefined, move: raven && !used && !swapped ? [raven] : [],
      body: split(col(focus(raven, raven ? `${houseName(raven)} chooses` : 'The Raven holder chooses', `Swap one of your orders, or look at the top card of ${app ? 'deck IV' : wild}. Whoever holds the Raven taps it on their device.`),
      options([{ label: 'Swap one of my orders', sub: 'with an unused order token', act: act('record/set', { step: 'P5', house: raven || ctx.house, value: 'swap', label: 'the Raven swapped an order', kind: 'step' }) },
        ...(!app ? [{ label: 'Look at the top card', sub: `of ${wild}, at the table`, act: act('record/set', { step: 'P5', house: raven || ctx.house, value: 'look', label: `the Raven looked at the top of ${wild}`, kind: 'step' }), selected: (g.records.P5 || {})[raven || ctx.house] === 'look' }] : [{ label: 'Look at deck IV', sub: used ? 'already used this round' : 'keep it on top or put it at the bottom', selected: peeking, disabled: used && !peeking, act: used ? '' : act('raven/look') }])]),
      app ? rules(only(g, [['Raided by Maneuver Warfare', 'No Raven this round.', 'tactics'], ['Afterwards (Mother of Dragons)', 'Remove Sea orders that sit on land areas.']])) : ''), right),
      footer: '', source: app ? 'Base game, FAQ, EPIC p. 7, ruling B1' : 'Base game p. 13, Mother of Dragons p. 10' };
  },

  A1: (ctx) => ({ body: split(focus(null, 'Resolve Raid orders', 'Each Raid removes an adjacent enemy Raid, Support or Consolidate Power order. A special Raid may also remove Defense.'),
    rules(only(ctx.game, [['A Consolidate Power is raided', 'The raider gains 1 Power, the owner loses 1.'], ['Special Raid', 'May instead steal 1 Gold or 1 Supply token from the raided house.', 'gold'], ['Alliance or Dynasty', 'Cannot raid each other; a Truce may.', 'diplomacy'],
      ['Mountain border', 'No Raid across it (a river allows it).', 'battles'], ['Iron Bank order', 'Can be raided, but the raider gains no Power.', (g) => dragons(g) && !on(g, 'loans')], ['Vassals', 'Their orders are resolved when it is their turn on the Throne track.', vassals]]))),
    footer: '', source: ['gold', 'diplomacy', 'battles'].some((m) => on(ctx.game, m)) ? 'EPIC p. 10, 12, 18' : 'Base game p. 14' }),

  A2: (ctx) => battleGuide(ctx),

  A3: (ctx) => (!on(ctx.game, 'gold') ? { body: split(col(focus(null, 'Resolve Consolidate Power orders', 'Remove the order and take your Power.'), rules(only(ctx.game, [['At sea', 'No Power. In a Port: 1 Power if no enemy Ship is in front of it.'], ['Vassals', 'Take no Power.', vassals]]))),
      rows(onlyRows(ctx.game, [[[], '1 Power, and 1 more per Power icon in the area', ''], [[], 'Special order: muster there instead, in an area with a Castle or Stronghold', ''],
        [[], 'Iron Bank order: take one face-up loan and pay the Power above its space; 1 less for the holder of Braavos', '', (g) => dragons(g) && !on(g, 'loans')]]), 'What an order gives')),
    footer: '', source: dragons(ctx.game) ? 'Base game p. 16, 25, Mother of Dragons p. 9–10' : 'Base game p. 16, 25' }
    : { body: split(col(focus(null, 'Resolve Consolidate Power orders', 'For each order, choose one of the three below.'), rules([['At sea', 'Only Gold.']])),
    rows([[[], '1 Power or 1 Gold', 'no extra for icons'], [[], 'Supply tokens: 1 per Supply icon here', 'max 3 held'], [[], 'Build a Fortification: only with no castle or fortification here', 'from the stock']], 'Choose one')),
    footer: footer([{ label: 'A Fortification was built: take one from the stock', kind: 'secondary', act: act('stock/take', { item: 'fortification' }), disabled: !ctx.game.stock.fortification.left }]),
    source: 'EPIC p. 12–13' }),

  A4: (ctx) => {
    const coin = ctx.game.council.coin;
    return { body: split(rows(onlyRows(ctx.game, [[[], '1 Power per Power icon in your areas', ''], [[], '1 Gold per Port with a Ship and no enemy Ship in front', ''], [[], 'Braavos holder: 1 Gold', ''],
      [coin ? [coin] : [], coin ? 'Master of Coin: 1 Gold' : 'Master of Coin: nobody this round', '', 'council'], [[], 'Update the Supply track', '']]), 'Checklist'),
      rules(only(ctx.game, [['Ports', 'Ships of Alliance or Dynasty partners are not enemies.', 'diplomacy'], ['Supply track', 'Set it lower to gain Supply tokens, or higher by spending them. Never more than 3 tokens.'], ['Tokens', "Change each house's tokens on the Houses tab."]]))),
      footer: '', source: 'EPIC p. 13' };
  },

  A5: (ctx) => {
    const g = ctx.game, me = ctx.house;
    const rec = g.records.A5 || {};
    const states = Object.fromEntries(playersOf(g).map((h) => [h, rec[h] ? ['done', rec[h]] : ['wait', 'waiting']]));
    if (me) states[me] = ['you', rec[me] ? `you: ${rec[me]}` : 'you'];
    const items = ['port', 'fortification', 'stronghold', 'bridge', ...(on(g, 'mercs') ? ['footmen', 'knights', 'ships', 'siege', 'merccards'] : [])].map((id) => {
      const s = STOCK.find((x) => x.id === id), left = g.stock[id].left;
      return { label: s.id === 'footmen' ? 'Mercenary footman' : s.id === 'knights' ? 'Mercenary knight' : s.id === 'ships' ? 'Mercenary ship' : s.id === 'siege' ? 'Siege engine' : s.name,
        sub: id === 'merccards' ? s.cost : `${s.cost.replace(/, or free with Consolidate$/, '')}, ${left} left`, disabled: !left || !me,
        act: left && me ? act('stock/take', { item: id, house: me, step: 'A5' }) : '' };
    });
    items.push({ label: 'Other, 2 Gold', sub: 'Garrison, Supply, gift', disabled: true });
    return { queue: queue(playersOf(g), states, 'Last action'),
      body: split(col(me ? focus(me, `Your turn, ${houseName(me)}?`, 'Buy one thing or pass; passing ends your buying. Gold is paid at the table, the app takes it from the stock.') : banner('Choose the house this device plays to buy here.')),
        `<div class="k-buy">${options(items, 5)}</div>`, '330px minmax(0,1fr)'),
      footer: footer([me ? { label: `${houseName(me)} passes`, kind: 'secondary', act: act('record/set', { step: 'A5', house: me, value: 'passed', label: 'passes in Spend Gold', kind: 'market' }) } : { label: 'Choose your house', kind: 'primary', href: '#/choose' }]),
      source: 'EPIC p. 13–15', move: me && !rec[me] ? [me] : [] };
  },

  A6: (ctx) => ({ body: split(rows(onlyRows(ctx.game, [[[], 'Remove all orders from the board', ''], [[], 'Discard revealed Tactics, draw back to 3', '', 'tactics'], [[], 'Every castle still under siege: its defender loses 1 Supply step or 1 unit there', '', 'battles'], [[], 'Stand routed units up; flip the Blade and the Raven back', '']]), 'Checklist'),
    rules(only(ctx.game, [['Sieges', 'Known only at the table; the app does not track them.', 'battles'], ['Supply step', 'A Supply token may be discarded instead.', (g) => on(g, 'gold') && on(g, 'battles')],
      ['Round effects end', words(ctx.game, ['Drought, Storm in the Skies and ', 'westeros'], ["this round's Tactic effects.", 'tactics'], ["the effects of this round's cards.", '!tactics'])],
      ['Vassals', 'Their commander gives them back; the choice starts new next Planning phase.', vassals]]))),
    footer: '', source: on(ctx.game, 'tactics') || on(ctx.game, 'battles') ? 'Base game p. 16, EPIC p. 12, 16' : 'Base game p. 16' }),

  E1: (ctx) => {
    const g = ctx.game, me = ctx.house;
    const rec = g.records.E1 || {}, deck = on(g, 'objectives');
    const own = (h) => hasExtra(g, h, 'objective');                 // the House Objective: every round it is met, next to a card
    const scorers = playersOf(g).filter((h) => h !== 'targaryen' && (deck || own(h)));
    const text = (h) => [rec[h], rec[`${h}#house`] && 'House +1'].filter(Boolean).join(', ');
    const open = (h) => (deck && !rec[h]) || (own(h) && !rec[`${h}#house`]);
    const states = Object.fromEntries(scorers.map((h) => [h, text(h) ? ['done', text(h)] : ['wait', 'waiting']]));
    if (scorers.includes(me) && open(me)) states[me] = ['you', text(me) || 'you'];
    const vp = ctx.ui.vp ?? 2;
    const notes = rules(only(g, [['VP per card', 'Differs per house: read it from the card.', 'objectives'], ['House Objectives', 'Not used in this game.', (x) => !withExtra(x, 'objective').length],
      ['House Objective', '1 VP in every round in which you meet it, next to an Objective card.', (x) => withExtra(x, 'objective').length > 0], ['Targaryen', 'Scores Loyalty tokens at once, not here: change its Victory Points on the Houses tab.', dragons]]));
    if (me === 'targaryen') return { queue: queue(scorers, states, 'Scored or passed'), body: split(focus(me, 'Targaryen has no Objectives', HOUSE_INFO.targaryen.objective), notes), footer: '', source: 'EPIC p. 6, 20' };
    const buttons = [];
    if (deck) buttons.push({ label: 'Score it', kind: 'primary', act: act('objective/score', { house: me, vp }), disabled: Boolean(rec[me]) });
    if (me && own(me)) buttons.push({ label: 'House Objective met: +1 VP', kind: deck ? 'secondary' : 'primary', act: act('house/objective', { house: me }), disabled: Boolean(rec[`${me}#house`]) });
    if (deck) buttons.push({ label: 'Pass', kind: 'secondary', act: act('record/set', { step: 'E1', house: me, value: 'passed', label: 'no Objective this round', kind: 'houses' }), disabled: Boolean(rec[me]) });
    const card = me && own(me) ? focus(null, 'Your House Objective', HOUSE_INFO[me].objective) : '';
    return { queue: queue(scorers, states, 'Scored or passed'),
      body: split(col(!me ? banner('Choose the house this device plays to score here.') : deck ? focus(me, `Score an Objective, ${houseName(me)}?`, 'Reveal one Objective card you have achieved, score its VP, then draw back to 3.') : '', card),
        col(deck ? stepper('VP on the card', vp, act('ui/add', { vp: -1, min: 0 }), act('ui/add', { vp: 1 })) : '', notes)),
      footer: footer(me ? buttons : [{ label: 'Choose your house', kind: 'primary', href: '#/choose' }]),
      source: 'EPIC p. 6', move: scorers.includes(me) && open(me) ? [me] : [] };
  },

  E2: (ctx) => {
    const g = ctx.game, v = victory(g);
    const dyn = v.dynasties[0];
    const winner = g.winner;
    const wins = on(g, 'wins'), last = roundsOf(g);
    const top = (key) => { const best = playersOf(g).filter((h) => waysToWin(g, h)[key]).map((h) => ({ h, v: key === 'vp' ? g.houses[h].vp : effectiveCastles(g, h) })).sort((x, y) => y.v - x.v)[0]; return best; };
    const castles = top('castles');
    const conditions = [...(wins ? [[[v.topVp.h], `7 Victory Points: highest is ${houseName(v.topVp.h)}`, String(v.topVp.v)]] : dragons(g) ? [[['targaryen'], 'Targaryen: 7 Loyalty tokens, Pentos included', String(g.houses.targaryen.vp)]] : []),
      ...(castles ? [[[castles.h], `7 Castles or Strongholds: highest is ${houseName(castles.h)}`, String(castles.v)]] : []),
      ...(wins && on(g, 'diplomacy') ? [[dyn ? [dyn.a, dyn.b] : [], dyn ? 'Dynasty: 10 VP and 10 castles together' : 'Dynasty: no Dynasty yet', dyn ? `${dyn.vp}, ${dyn.castles}` : '–']] : []),
      ...(wins ? [[[], `Throne, Blade or Raven held 4 rounds${on(g, 'diplomacy') ? '; Dynasty leading tracks' : ''}`, 'table']] : [])];
    const end = wins ? 'highest VP plus castles wins' : dragons(g) ? 'the highest place on the victory track wins' : 'the most Castles and Strongholds win';
    const status = winner ? banner(`${houseName(winner.house)} has won${winner.reason ? ': ' + winner.reason : ''}.`, 'good')
      : v.winners.length ? banner(`${v.winners.map((w) => `${houseName(w.house)} (${w.reason})`).join(', ')} may have won: confirm below.`, 'good')
      : v.lastRound ? banner(`Round ${last} is over: ${end}.`, 'good') : banner(`Nobody has won. Round ${g.round + 1} starts.`, 'good');
    const picking = ctx.ui.pickWinner;
    const pick = picking ? options(housesOf(g).map((h) => ({ label: h.name, act: act('win/confirm', { house: h.id, reason: v.winners.find((w) => w.house === h.id)?.reason || 'confirmed at the table' }) })), 3) : '';
    return { body: split(rows(conditions, 'Win conditions'), col(status, pick, rules(only(g, [['Several winners', 'Single houses beat a Dynasty; then the highest VP plus castles; then Throne order.', 'wins'], [`After round ${last}`, `${end[0].toUpperCase()}${end.slice(1)}.`],
      ['At once', 'The seventh Castle or Stronghold ends the game the moment it is taken.', '!wins'], ['Ties', 'More Strongholds, then the Supply track, then available Power, then the Iron Throne track.', '!wins'], ['Vassals', "Can't win.", vassals]])))),
      footer: footer([{ label: picking ? 'Cancel' : 'A house has won', kind: 'secondary', act: act('ui/set', { pickWinner: !picking }) }]),
      source: wins ? 'EPIC p. 5' : dragons(g) ? 'Base game p. 16, Mother of Dragons p. 7' : 'Base game p. 16' };
  }
};

// ---- Action 2: the general, resettable battle guide (canvas board Round-MarchToBattle) ----
// [mode, title, lines] per step, each with an optional need at the end; a line is a text, or [text, need].
const KINDS = [['land', 'Field battle'], ['siege', 'Siege', 'battles'], ['sea', 'Sea battle'], ['neutral', 'Neutral force'], ['move', 'Moving']];
const SUPPORT_RULES = [['Dynasty can’t refuse; Truce or better never backs the other side.', 'diplomacy'], ['Ships back a land battle at −1 and lose that order. None across Mountain or River borders.', 'battles'], ['Ships may back a land battle; land units never back a sea battle.', '!battles'], 'Power gifts only now.'];
const TIDES = ['Each side draws one Tides of Battle card and looks at it (all Tides cards are reshuffled before each battle).'];
const BLADE = [['If its holder fights here and has not used it this round: discard its Tides card and draw a new one before the reveal, or add +1 after it.', 'tides'], ['If its holder fights here and has not used it this round: it may add +1 to its strength.', '!tides'],
  ['Its holder may do the same for a vassal it commands.', vassals]];
const CARD_ORDER = 'Card texts: Ignore and Cancel first, then "immediately", then the rest, each in Throne order. Win or lose texts once the winner is known; "after combat" at the very end.';
const VASSAL_CARDS = ['A vassal: its commander shuffles the common deck of vassal cards, draws 3 and plays 1.', modVassals];
const TIE = [['Higher total wins. A tie is Matching Forces: both sides take casualties, and the house higher on the Fiefdoms track still wins.', 'matching'], ['Higher total wins. On a tie the house higher on the Fiefdoms track wins.', '!matching']];
const LOOT = [['Taking a Castle or Stronghold: Loot 1 Gold, 1 Supply token, or pay 1 Power for a hostage from the loser’s cells.', (g) => on(g, 'battles') && on(g, 'gold') && on(g, 'hostages')],
  ['Taking a Castle or Stronghold: Loot 1 Gold or 1 Supply token.', (g) => on(g, 'battles') && on(g, 'gold') && !on(g, 'hostages')], ['Taking a Castle or Stronghold: for 1 Power, take a hostage from the loser’s cells.', (g) => on(g, 'battles') && !on(g, 'gold') && on(g, 'hostages')]];
const GUIDE_STEPS = {
  land: [
    ['turn', 'Call for support', ['Every house with a Support order next to the battle says whom it backs: attacker, defender or neither.', ...SUPPORT_RULES]],
    ['all', 'Reveal House cards', ['Attacker and defender each choose a House card and reveal them together.', VASSAL_CARDS, CARD_ORDER]],
    ['all', 'Tides of Battle', TIDES, 'tides'],
    ['one', 'Valyrian Steel Blade', BLADE],
    ['all', 'Add up, find the winner', [['Footman 1, Knight 2, Siege engine 0 (it counts only in a siege). An army with an Archer and a Defense or Support order gets +1.', 'battles'], ['Footman 1, Knight 2, Siege engine 4 when attacking, or backing an attack on, a Castle or Stronghold, otherwise 0.', '!battles'],
      ['A Dragon counts what the Dragon strength track shows.', dragons], ['Add order bonus, support, House card and Tides.', 'tides'], ['Add order bonus, garrison, support and House card.', '!tides'], ...TIE]],
    ['turn', 'Casualties, retreat', ['Swords beyond the loser’s towers: one casualty each.', ['Skulls on a Tides card: one casualty each for the other side, whoever wins.', 'tides'],
      ['Hostage: the winner may take one casualty fewer, or destroy an army that cannot retreat, to claim the loser’s House card; the loser can pay 4 Power to stop it. At most 2 hostages.', 'hostages'],
      'A losing attacker goes back where it came from; a losing defender retreats to one adjacent empty or own area. Retreated units are routed; units that cannot retreat are destroyed.', ...LOOT]]
  ],
  siege: [
    ['one', 'Defender: siege or normal', ['When the attacker marches in, the defender of the castle chooses: a siege, or a normal battle (ruling V3-1: before the Call for support).', 'Normal battle: switch the guide to Field battle.']],
    ['turn', 'Call for support', ['Every house with a Support order next to the castle says whom it backs: attacker, defender or neither.', ...SUPPORT_RULES]],
    ['all', 'Reveal House cards', ['Both sides choose a House card and reveal them together.', VASSAL_CARDS, ['Hidden Mole: after the reveal, the attacker or an attack supporter may turn the siege into a normal battle.', 'intrigue']]],
    ['all', 'Tides of Battle', TIDES, 'tides'],
    ['one', 'Valyrian Steel Blade', BLADE],
    ['all', 'Add up, siege values', ['Knights count 1. An army with an Archer gets +1. Siege engines count 4 attacking (or supporting the attack), 2 defending.', ['A Dragon counts what the Dragon strength track shows.', dragons], 'Defense order: +1 tower; a special Defense order at a Stronghold: +2. Then compare the totals as in a field battle.']],
    ['turn', 'Result', ['Nobody retreats or is routed. Defender wins: the attacker only takes the sword casualties.', ['Attacker wins: extra swords equal to the strength difference. No defenders left: the attacker takes the castle, whoever won a tie (ruling C7), and may Loot.', (g) => LOOT.some((x) => x[1](g))],
      ['Attacker wins: extra swords equal to the strength difference. No defenders left: the attacker takes the castle, whoever won a tie (ruling C7).', (g) => !LOOT.some((x) => x[1](g))],
      'Defenders left: the castle stays besieged; at Clean up the defender loses 1 Supply step or 1 unit there.', ['Escape Tunnels: a defender who loses takes no casualties and retreats normally.', 'intrigue']]]
  ],
  sea: [
    ['turn', 'Call for support', ['Only ships support a sea battle: houses with ships on a Support order next to the sea area say whom they back.']],
    ['all', 'Reveal House cards', ['Both sides choose a House card and reveal them together.', VASSAL_CARDS, CARD_ORDER]],
    ['all', 'Tides of Battle', TIDES, 'tides'],
    ['one', 'Valyrian Steel Blade', BLADE],
    ['all', 'Add up, find the winner', [['Each ship counts 1; an army with a Flagship gets +1.', 'battles'], ['Each ship counts 1.', '!battles'], ['Add order bonus, support, House card and Tides.', 'tides'], ['Add order bonus, support and House card.', '!tides'], ...TIE]],
    ['turn', 'Casualties and retreat', ['Swords beyond the loser’s towers: one ship each.', ['Skulls on a Tides card: one each for the other side.', 'tides'], 'Losing attacker: back where it came from. Losing defender: an adjacent empty or own sea area, or an own port. Ships that cannot retreat are destroyed.']]
  ],
  move: [
    ['turn', 'March and move', ['Units move to adjacent areas or by ship transport; one March order starts at most one battle. Leaving an area empty: a Power token can keep it.',
      ['Knights may move 2 areas if neither move starts a battle; then they are routed. Swamp border: a marching Knight counts 1 this round and gets no second move.', 'battles'],
      ['Mountain or River border: only one Footman or Archer crosses, and only without a battle. A Bridge connects the two areas across its river.', 'battles'],
      ['Open Sea: fleets of several houses may share it; whoever moves in decides whether to fight. Ship transport through it only if everyone there is at Alliance or Dynasty.', (g) => on(g, 'battles') && on(g, 'diplomacy')],
      ['A Dragon marches, or flies to any land area.', dragons], ['A commander can’t enter areas of the own vassals.', modVassals]]]
  ],
  neutral: [
    ['turn', 'Call for support', ['Houses with a Support order next to the area may back the attacker. The neutral force gets no support.']],
    ['one', 'Add up the attacker', [['Units, March order bonus and support. No House cards, no Tides of Battle, no Valyrian Steel Blade.', 'tides'], ['Units, March order bonus and support. No House cards, no Valyrian Steel Blade.', '!tides']]],
    ['one', 'Result', ['Equal to or above the value on the token: remove the token and move in.', 'Below it: the units cannot move into that area.']]
  ]
};
const guideSteps = (g, kind) => GUIDE_STEPS[kind].filter((x) => needed(g, x[3])).map(([m, title, texts]) => [m, title, texts.filter((t) => typeof t === 'string' || needed(g, t[1])).map((t) => (typeof t === 'string' ? t : t[0]))]);
const GM = { all: ['≡ both sides', '#8a5e12'], turn: ['→ in turn', '#2d5878'], one: ['● one house', '#5d3f7a'] };

function battleGuide(ctx) {
  const g = ctx.game;
  const shown = KINDS.filter((k) => needed(g, k[2]));
  const kind = shown.some(([k]) => k === ctx.ui.battleKind) ? ctx.ui.battleKind : 'land';
  const list = guideSteps(g, kind), cardLines = battleCards(g);
  const step = Math.min(ctx.ui.battleStep || 0, list.length - 1);
  const showCards = Boolean(ctx.ui.battleCards) && cardLines.length > 0;
  const [nm, ntitle, rawLines] = showCards ? ['all', 'Cards that can act in a battle', cardLines] : list[step];
  const blade = holder(ctx.game, 'blade');
  const nlines = blade ? rawLines.map((t) => t.replace('If its holder fights', `If its holder, ${houseName(blade)}, fights`)) : rawLines;
  const last = step === list.length - 1;
  const kinds = shown.map(([k, label]) => `<button type="button" aria-pressed="${k === kind}" ${act('ui/set', { battleKind: k, battleStep: 0, battleStatus: '', battleCards: false })} style="min-height:44px;padding:0 14px;border-radius:10px;font:600 15px ${BAR};${k === kind ? 'border:0;background:#8d2a22;color:#fbe9cf' : 'border:1px solid rgba(42,32,23,.4);background:rgba(255,255,255,.3);color:#2a2017'}">${label}</button>`).join('');
  const steps = list.map(([m, title], i) => {
    const state = i < step ? 'done' : i === step ? 'now' : 'next';
    const box = 'flex:1;min-width:0;min-height:52px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:1px;padding:4px 8px;text-align:left;border-radius:8px;'
      + (state === 'now' ? 'border:0;background:#8d2a22;color:#fbe9cf' : state === 'done' ? 'border:0;background:rgba(42,32,23,.12);color:#66543d' : 'background:rgba(255,255,255,.35);color:#2a2017;border:1px dashed rgba(42,32,23,.35)');
    return `<li style="display:flex"><button type="button" ${state === 'now' ? 'aria-current="step"' : ''} ${act('ui/set', { battleStep: i, battleStatus: '', battleCards: false })} style="${box}"><span style="font:600 12px ${BAR};color:${state === 'now' ? '#fbe9cf' : GM[m][1]}">${state === 'done' ? '✓ ' : ''}${GM[m][0]}</span><span style="font-size:14px;line-height:1.1">${esc(title)}</span></button></li>`;
  }).join('');
  const backOff = step === 0;
  const drought = inEffect(ctx, 'Drought') ? `<p style="margin:0;font:600 15px ${BAR};color:#8a5e12">Drought this round: river borders are passable.</p>` : '';
  const body = `${drought}
    <section aria-labelledby="mb-guide" style="flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;padding:8px 14px;border-radius:12px;background:rgba(42,32,23,.07);border:2px solid #8d2a22">
      <div class="k-guidehead" style="display:flex;align-items:center;gap:10px">
        <h2 id="mb-guide" style="margin:0;font-size:20px">Battle guide</h2>
        <div role="group" aria-label="Kind of battle" class="k-kinds" style="flex:1;display:flex;gap:6px;flex-wrap:wrap">${kinds}</div>
        ${!cardLines.length ? '' : `<button type="button" aria-pressed="${showCards}" ${act('ui/set', { battleCards: !showCards })} style="flex:none;min-height:44px;padding:0 14px;border-radius:10px;font:600 15px ${BAR};${showCards ? 'border:0;background:#2a2017;color:#e8d7ae' : 'border:1px solid rgba(42,32,23,.45);background:transparent;color:#2a2017'}">Cards</button>`}
        <button type="button" ${act('ui/set', { battleKind: 'land', battleStep: 0, battleStatus: 'Guide reset', battleCards: false })} style="flex:none;min-height:44px;display:flex;align-items:center;gap:6px;padding:0 14px;border-radius:10px;border:1px solid rgba(42,32,23,.45);background:transparent;color:#2a2017;font:600 15px ${BAR}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v6h6"/><path d="M4.6 15a8 8 0 1 0 1.9-8.3L4 10"/></svg>Reset guide</button>
      </div>
      <ol aria-label="Battle steps" class="k-guidesteps" style="list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(${Math.max(5, list.length)},minmax(0,1fr));gap:6px">${steps}</ol>
      <div style="flex:1 1 auto;min-height:72px;overflow:auto;padding:6px 14px;border-radius:10px;background:rgba(255,255,255,.4);border:1px solid rgba(42,32,23,.2)">
        <div style="display:flex;align-items:baseline;gap:10px"><span style="font:600 13px ${BAR};color:#66543d">${showCards ? 'All battles' : `Step ${step + 1} of ${list.length}`}</span><h3 style="margin:0;font-size:21px">${esc(ntitle)}</h3><span style="font:600 13px ${BAR};color:${GM[nm][1]}">${GM[nm][0]}</span></div>
        <ul style="margin:0;padding:0 0 0 18px;font-size:15px;line-height:1.3">${nlines.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      </div>
      <div style="display:flex;align-items:center;gap:10px">
        <button type="button" ${backOff ? 'aria-disabled="true"' : act('ui/set', { battleStep: step - 1, battleStatus: '', battleCards: false })} style="min-height:48px;padding:0 16px;border-radius:10px;border:1px solid rgba(42,32,23,.45);background:transparent;color:#2a2017;font:600 16px ${BAR};${backOff ? 'opacity:.4;cursor:default' : ''}">‹ Previous battle step</button>
        <button type="button" ${act('ui/set', last ? { battleStep: 0, battleStatus: kind === 'move' ? 'Ready for the next March order.' : 'Battle done. Ready for the next one.', battleCards: false } : { battleStep: step + 1, battleStatus: '', battleCards: false })} style="min-height:48px;padding:0 18px;border-radius:10px;border:0;background:#2a2017;color:#e8d7ae;font:600 16px ${BAR}">${last ? (kind === 'move' ? 'Done' : 'Battle done, reset') : 'Next battle step ›'}</button>
        <span role="status" style="font:600 14px ${BAR};color:#3f6b2a">${esc(ctx.ui.battleStatus || '')}</span>
      </div>
    </section>`;
  return { body, footer: '', source: on(g, 'battles') ? 'Base game p. 18–23, FAQ p. 1, EPIC p. 12, 15–18, Matching Forces' : on(g, 'tides') || vassals(g) || dragons(g) ? 'Base game p. 18–23, Mother of Dragons p. 6–8' : 'Base game p. 18–23' };
}

// After a confirmed win (no canvas board for this; styled like the start screen). "Back to the round" hides it on this device.
function endScreen(ctx) {
  const g = ctx.game, w = g.winner;
  const reason = w.reason ? w.reason[0].toUpperCase() + w.reason.slice(1) : 'Confirmed at the table';
  const b = 'min-height:56px;padding:0 24px;border-radius:14px;font-size:19px;font-weight:600';
  // EPIC adds Victory Points and castles; without them the victory track decides
  const track = (h) => (waysToWin(g, h).castles ? effectiveCastles(g, h) : g.houses[h].vp);
  const points = (h) => (on(g, 'wins') ? g.houses[h].vp + effectiveCastles(g, h) : track(h));
  const standing = playersOf(g).slice().sort((x, y) => points(y) - points(x) || g.houses[y].vp - g.houses[x].vp);
  const said = (h) => (on(g, 'wins') ? `${g.houses[h].vp} VP, ${effectiveCastles(g, h)} castles` : h === 'targaryen' ? `${g.houses[h].vp} VP` : `${effectiveCastles(g, h)} castles`);
  const list = standing.map((h, i) => `<li style="display:grid;grid-template-columns:24px 30px minmax(0,1fr) auto;gap:10px;align-items:center;padding:5px 0;border-top:1px solid #3b2a1d"><span style="font:600 16px ${BAR};color:#b9a88a">${i + 1}</span><img src="${sigil(h)}" alt="" style="width:30px;height:30px"><span style="font-size:18px;text-align:left${h === w.house ? ';font-weight:700;color:#ead08a' : ''}">${esc(houseName(h))}</span><span style="font:600 16px ${BAR}">${said(h)}</span></li>`).join('');
  // the win is in the Log like every change; whoever sees this screen can take a wrong one back
  const can = ctx.replay ? new Set() : undoable(ctx.log);
  const win = ctx.log.slice().reverse().find((e) => can.has(e.id) && e.action.type === 'win/confirm');
  const main = `<main class="k-main" style="flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;gap:14px;padding:24px 20px;text-align:center;overflow:auto">
    <img src="${sigil(w.house)}" alt="" style="width:84px;height:84px">
    <h1 style="margin:0;font-size:38px">${esc(houseName(w.house))} has won</h1>
    <p style="margin:0;font-size:18px;color:#b9a88a">${esc(reason)}, round ${w.round}.</p>
    <ol style="list-style:none;margin:0;padding:0;width:100%;max-width:900px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));column-gap:32px">${list}</ol>
    <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center">
      <button type="button" ${act('ui/set', { hideEnd: true })} style="${b};border:1px solid #5a4330;background:#3b2a1d;color:#eadfc8">Back to the round</button>
      ${ctx.replay ? '' : `<button type="button" ${act('replay/open', { id: 'current', at: 0 })} style="${b};border:1px solid #5a4330;background:#3b2a1d;color:#eadfc8">Watch the replay</button>
      <button type="button" ${act('replay/open', { id: 'current', at: 'end', view: 'summary' })} style="${b};border:1px solid #5a4330;background:#3b2a1d;color:#eadfc8">Round summary</button>
      <button type="button" ${act('game/menu')} style="${b};border:0;background:#c9a24c;color:#211710">New game or example…</button>`}
    </div>
    ${win ? `<p style="margin:0;font-size:15px;color:#b9a88a">A wrong win? <button type="button" ${act('undo/entry', { id: win.id, version: win.version })} style="min-height:44px;padding:0 12px;border:0;background:none;color:#ead08a;font-size:16px;text-decoration:underline">Take it back</button></p>` : ''}</main>`;
  return frame({ game: g, house: ctx.house, tab: 'round', body: main, move: [w.house] });
}

// One step's renderer output, ready for the step frame.
function stepParts(ctx, step) {
  const r = STEP_RENDER[step.id](ctx);
  const bar = abilityBar(ctx, step.id);
  const bodyHtml = bar + (bar && ctx.ui.abilities ? abilityList(ctx, step.id) : (r.queue || '') + r.body);
  return { r, step: { ...step, ...position(step, ctx.game), mode: r.mode || step.mode },
    parts: { title: r.title, modeText: r.modeText, bodyHtml, footerHtml: r.footer, source: r.source, cardsNow: r.cardsNow ?? cardsAt(ctx.game, step.id) } };
}

export function renderRound(ctx) {
  if (ctx.game.winner && !ctx.ui.hideEnd) return endScreen(ctx);
  // an unknown step id (a damaged or very old save) shows the first step instead of failing
  const { r, step, parts } = stepParts(ctx, stepById(ctx.game.step, ctx.game) || stepsOf(ctx.game)[0]);
  return frame({ game: ctx.game, house: ctx.house, tab: 'round', body: stepFrame(ctx.game, step, parts), move: r.move || [] });
}

// TEMPORARY (test tab): the Deck step of deck d as the Round tab shows it, without the step rows around it.
export function deckStepCard(ctx, d, id) {
  const { step, parts } = stepParts(ctx, stepById(['', 'W3', 'W4', 'W5', 'W6', 'WT'][d], ctx.game));
  return stepCard(step, { ...parts, id });
}
