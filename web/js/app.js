// App shell: routes (#/round, #/houses, …), renders the current screen, handles taps.
import { store } from './store.js';
import { renderRound } from './views/round.js';
import { renderHouses } from './views/houses.js';
import { renderRelations } from './views/relations.js';
import { renderWesteros } from './views/westeros.js';
import { renderLoans, renderMarket, renderLog, renderChoose, renderSetup } from './views/other.js';
import { renderGather } from './views/gather.js';
import { renderNewGame, newDraft, changeDraft } from './views/newgame.js';
import { renderGlossary } from './views/glossary.js';
import { renderTest } from './views/test.js';
import { TEST_TAB, tabsOf } from './ui/chrome.js';
import { withPopup, ask } from './ui/overlay.js';
import { replayBar, renderGames, renderSummary, readPanel, showRound, hideRound } from './views/replay.js';
import { logAt, nextRoundIndex, prevRoundIndex } from './core/replay.js';
import { houseName } from './core/data.js';
import { isPlayer } from './core/setup.js';
import { stepById } from './core/steps.js';
import { API_BASE } from './api.js';

const app = document.getElementById('app');
// The replay bar lives outside #app so dragging its slider survives the re-render of the screens.
const bar = document.getElementById('replaybar') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'replaybar' }));
let seeking = false;
const ui = {};                       // this device only: open menus, picks, peeks
const narrowQuery = window.matchMedia('(max-width: 760px)');

const VIEWS = { round: renderRound, houses: renderHouses, relations: renderRelations, westeros: renderWesteros, loans: renderLoans, market: renderMarket, log: renderLog, glossary: renderGlossary,
  ...(TEST_TAB ? { test: renderTest } : {}) };   // TEMPORARY test tab, only with ?test

// '#/glossary/houses/stark' -> ['glossary', 'houses', 'stark']
const address = () => (location.hash || '#/round').replace(/^#\//, '').split('/');
const route = () => address()[0] || 'round';

function render() {
  const rp = store.replay;
  const shown = rp ? rp.frames[rp.index] : null;           // in a replay: the game as it was
  const r = route();
  const ctx = { game: shown ? shown.g : store.game, log: shown ? logAt(rp.frames, rp.index) : store.log, house: store.house, ui, cards: store.cards, cardById: store.cardById, narrow: narrowQuery.matches,
    houseCards: store.houseCards, path: address().slice(1), replay: rp, route: r, games: store.games, joinUrl: store.joinUrl, device: store.deviceId };
  // a tab this game doesn't have (its rules are off) shows the Round tab
  const view = (g) => (tabsOf(g).some(([id]) => id === r) && VIEWS[r]) || renderRound;
  // the table started while this device was changing its line-up: too late
  if (ui.draft && !ui.draft.fresh && !(store.game && store.game.phase === 'gathering')) ui.draft = null;
  let html;
  if (r === 'games') html = renderGames(ctx);
  else if (rp) html = r === 'summary' ? renderSummary(ctx) : ctx.game && ctx.game.phase === 'gathering' ? renderGather(ctx) : view(ctx.game)(ctx);
  else if (ui.draft) html = renderNewGame(ctx);
  else if (!store.game || ui.menu) html = renderSetup(ctx, { menu: Boolean(store.game && ui.menu) });
  else if (r === 'glossary' && (store.game.phase === 'gathering' || isPlayer(store.game, store.house))) html = renderGlossary(ctx);
  else if (store.game.phase === 'gathering') html = renderGather(ctx);
  else if (r === 'choose' || !isPlayer(store.game, store.house)) html = renderChoose(ctx);
  else html = view(store.game)(ctx);
  if (store.message) html += `<div class="k-status" role="status">${escapeHtml(store.message)}</div>`;
  else if (!store.online) html += '<div class="k-status k-offline" role="status">Connection to the server lost. Changes will not be saved until it is back.</div>';
  const keep = [...app.querySelectorAll(SCROLLS)].map((e) => e.scrollTop);
  const was = document.activeElement && document.activeElement.closest(`${REL_MENU}, .k-newgame`) ? document.activeElement.dataset : null;
  app.innerHTML = html;
  const screen = ui.draft ? `${r}/${ui.draft.page}` : r === 'glossary' ? location.hash : r;   // a new page starts at its top
  if (sameScreen === screen) app.querySelectorAll(SCROLLS).forEach((e, i) => { e.scrollTop = keep[i] || 0; });
  // Relations options (tablet popover, phone sheet): focus goes into them and stays on the same button
  const menu = app.querySelector(REL_MENU);
  if (menu) {
    const buttons = [...menu.querySelectorAll('button')];
    const to = (was && buttons.find((b) => b.dataset.act === was.act && b.dataset.p === was.p)) || buttons.find((b) => b.getAttribute('aria-disabled') !== 'true');
    if (to) to.focus({ preventScroll: true });
  }
  // a switch of the line-up keeps the keyboard focus
  if (was && !menu) { const to = [...app.querySelectorAll('.k-newgame button')].find((x) => x.dataset.act === was.act && x.dataset.p === was.p); if (to) to.focus({ preventScroll: true }); }
  sameScreen = screen;
  document.body.classList.toggle('k-replaying', Boolean(rp));
  if (!rp) bar.innerHTML = '';
  else if (!seeking) {
    // keep keyboard focus on the same control across the re-render
    const a = document.activeElement && bar.contains(document.activeElement) ? document.activeElement : null;
    bar.innerHTML = replayBar(ctx);
    if (a) {
      const same = [...bar.querySelectorAll('[data-replay-seek], [data-act]')].find((b) => (a.matches('[data-replay-seek]') ? b.matches('[data-replay-seek]') : b.dataset.act === a.dataset.act && b.dataset.p === a.dataset.p));
      if (same) same.focus();
    }
  }
}
let sameScreen = null;
const SCROLLS = '.k-body, .k-main, .k-loglist';
const REL_MENU = '.k-relpop, .k-relsheet';
const escapeHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// UI-only actions (never sent to the server)
const LOCAL = {
  'ui/set': (p) => { Object.assign(ui, p); },
  'ui/add': (p) => {
    for (const [k, v] of Object.entries(p)) if (k !== 'min') ui[k] = Math.max(p.min ?? 0, (ui[k] ?? (k === 'vp' ? 2 : 0)) + v);
  },
  'house/choose': async (p) => { const ok = await store.join(p.house); if (route() === 'choose') location.hash = '#/round'; return ok; },
  'games/open': async () => { location.hash = '#/games'; await store.loadGames(); },
  'replay/open': async (p) => { if (await store.openReplay(p.id, p.at)) location.hash = p.view === 'summary' ? '#/summary' : '#/round'; },
  'replay/exit': () => { store.exitReplay(); location.hash = '#/log'; },
  'replay/play': () => { if (store.replay.playing) store.pause(); else store.play(); },
  'replay/step': (p) => { store.pause(); store.seek(store.replay.index + p.delta); },
  'replay/round': (p) => {
    const rp = store.replay;
    store.pause();
    store.seek(p.delta > 0 ? nextRoundIndex(rp.frames, rp.index) : prevRoundIndex(rp.frames, rp.index));
  },
  'game/menu': () => { ui.menu = true; },
  // the line-up (views/newgame.js): a draft on this device until it is saved
  'setup/open': (p) => { ui.draft = newDraft(p.fresh ? null : store.game.setup, p.fresh); },
  'setup/cancel': () => { ui.draft = null; },
  'setup/save': async () => {
    const { setup, fresh } = ui.draft;
    const ok = fresh ? await store.newGame(setup) : await store.dispatch({ type: 'game/setup', setup });
    if (ok) { Object.assign(ui, { draft: null, menu: false, gatherPick: null, choosePick: null }); if (fresh) location.hash = '#/round'; }
    return ok;
  },
  'game/example': () => { ui.menu = false; return store.exampleGame(); },
  'undo': async () => {
    const e = store.lastOwn();
    if (e) await undoEntry(e);
    else store.say(`${houseName(store.house)} has nothing to undo.`);
  },
  'undo/entry': (p) => undoEntry(p),
  'peek/maester': async (p) => {
    const ok = await store.dispatch({ type: 'westeros/peek', kind: 'maester', house: store.game.council.maester, decks: p.decks });
    if (ok) Object.assign(ui, { peek: { kind: 'maester', decks: p.decks }, maesterPick: false, maesterDecks: [] });
    return ok;
  },
  'deck4/done': async (p) => {
    // Deck IV: record the result from the total of all bids, then go on (board "Round, Westeros 6")
    if (!(await store.dispatch({ type: 'westeros/deck4', ...p }))) return false;
    ui.bidTotal = null;
    return store.dispatch({ type: 'step/next', from: 'W6' });
  },
  'raven/look': async () => {
    const ok = await store.dispatch({ type: 'westeros/peek', kind: 'raven', house: store.house });
    if (ok) ui.peek = 'raven';
    return ok;
  }
};
// The local actions that also change the shared game: they get the pop-up like every other change.
const SAVES = new Set(['setup/save', 'game/example', 'peek/maester', 'deck4/done', 'raven/look']);
// Picking a house is told to the others only while the table gathers.
const joins = (p) => Boolean(!store.replay && store.game && store.game.phase === 'gathering' && (store.game.joined || {})[store.deviceId] !== p.house);

// Change the shared game behind the pop-up: it shows what was saved and blocks every other button for a second.
// change() -> true, false, or 'ask' when a question to the player comes first.
function saving(change) {
  return withPopup(async () => {
    store.saved = [];
    const ok = await change();
    render();
    if (ok === 'ask') return { quiet: true };
    if (!ok) return { ok: false, lines: [store.message] };
    const undone = /^Undone: /;
    return { ok: true, title: undone.test(store.saved[0]) ? 'Undone' : 'Saved', lines: store.saved.map((t) => t.replace(undone, '')) };
  });
}

// Undo one Log entry. When later actions depend on it, the player sees them and decides.
async function undoEntry(target) {
  let agreed = [];
  for (;;) {
    let plan = null;
    await saving(async () => {
      const r = await store.undo(target, agreed);
      plan = r.ask;
      return plan ? 'ask' : r.ok;
    });
    if (!plan) break;
    const { entry, also } = plan;
    const n = also.length;
    const yes = await ask({
      title: n === 1 ? 'A later action depends on this one' : `${n} later actions depend on this one`,
      text: `“${entry.summary}” can only be undone together with:`,
      items: also.map((e) => ({ where: `${e.house ? houseName(e.house) : 'No house'}, round ${e.round}${stepById(e.step) ? `, ${stepById(e.step).label}` : ''}`, text: e.summary })),
      ok: n === 1 ? 'OK, undo both' : `OK, undo all ${n + 1}` });
    if (!yes) return;
    agreed = also.map((e) => e.id);
  }
  ui.logPick = null;
}

// after a shared action, close the local helpers that belonged to it
const AFTER = {
  'relation/raise': () => { ui.cell = null; ui.relStage = null; },
  'relation/lower': () => { ui.cell = null; ui.relStage = null; },
  'relation/break': () => { ui.cell = null; ui.relStage = null; },
  'marriage/set': () => { ui.cell = null; ui.relStage = null; ui.marryHint = false; },
  'hostage/add': () => { Object.assign(ui, { addHostage: false, hHolder: null, hOwner: null }); },
  'hostage/execute': () => { Object.assign(ui, { favour: 0, against: 0, execId: null }); },
  'council/assign': () => { ui.reassignPick = null; },
  'track/assign': () => { ui.trackPick = null; },
  'westeros/raven': () => { ui.peek = null; },
  'win/confirm': () => { ui.pickWinner = false; ui.hideEnd = false; },
  'order/ban': () => { ui.banPick = null; },
  'loan/take': () => { ui.redLoans = false; },
  'step/next': () => { Object.assign(ui, { battleStep: 0, peek: null, bidTotal: null, banPick: null, favour: 0, against: 0, execId: null, redLoans: false }); },
  'step/prev': () => { Object.assign(ui, { redLoans: false, peek: null, bidTotal: null, banPick: null }); },
  'step/goto': () => { Object.assign(ui, { redLoans: false, peek: null, bidTotal: null, banPick: null }); }
};

// In a replay only looking around is allowed: no change reaches the shared game.
const REPLAY_OK = /^(ui\/|replay\/|games\/|house\/choose$)/;

async function onClick(ev) {
  const el = ev.target.closest('[data-act]');
  if (!el || el.getAttribute('aria-disabled') === 'true') return;
  ev.preventDefault();
  const name = el.dataset.act;
  const params = el.dataset.p ? JSON.parse(el.dataset.p) : {};
  if (el.closest('.k-test')) return;                         // the test tab only shows; nothing on it changes the game
  if (store.replay && !REPLAY_OK.test(name)) { store.say('This is a replay. Exit the replay to change the game.'); return; }
  if (name.startsWith('draft/')) { ui.draft = changeDraft(ui.draft, name.slice(6), params); render(); return; }
  if (LOCAL[name]) {
    if (SAVES.has(name) || (name === 'house/choose' && joins(params))) await saving(() => LOCAL[name](params));
    else await LOCAL[name](params);
    render();
    return;
  }
  // a shuffle shows nothing new on the deck: "Shuffling…" over it while the pop-up is there
  if (name === 'westeros/shuffle') { ui.shuffling = [params.deck]; render(); }
  try {
    await saving(async () => {
      const ok = await store.dispatch({ type: name, ...params });
      if (ok && AFTER[name]) AFTER[name]();
      return ok;
    });
  } finally {
    ui.shuffling = [];
    render();
  }
}
app.addEventListener('click', onClick);
bar.addEventListener('click', onClick);

// The replay slider: move while dragging without rebuilding the bar, rebuild on release.
bar.addEventListener('pointerdown', (ev) => { if (ev.target.matches('[data-replay-seek]')) seeking = true; });
window.addEventListener('pointerup', () => { if (seeking) { seeking = false; render(); } });
bar.addEventListener('input', (ev) => {
  if (!ev.target.matches('[data-replay-seek]') || !store.replay) return;
  store.pause();
  store.seek(Number(ev.target.value));
});

// Round summary panels: the crosshair follows the pointer or a finger; arrow keys step through the rounds.
const plotAt = (ev) => (ev.target.closest ? ev.target.closest('.k-sumplot') : null);
app.addEventListener('pointermove', (ev) => { const svg = plotAt(ev); if (svg) readPanel(svg, ev.clientX); });
app.addEventListener('pointerdown', (ev) => { const svg = plotAt(ev); if (svg) readPanel(svg, ev.clientX); });
app.addEventListener('pointerout', (ev) => { const svg = plotAt(ev); if (svg && ev.pointerType === 'mouse' && !svg.contains(ev.relatedTarget)) hideRound(svg); });
app.addEventListener('focusout', (ev) => { const svg = plotAt(ev); if (svg) hideRound(svg); });
app.addEventListener('keydown', (ev) => {
  const svg = plotAt(ev);
  if (!svg || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
  ev.preventDefault();
  const n = svg.dataset.xs.split(',').length;
  const k = svg.dataset.k === undefined ? n - 1 : Number(svg.dataset.k);
  showRound(svg, ev.key === 'Home' ? 0 : ev.key === 'End' ? n - 1 : k + (ev.key === 'ArrowRight' ? 1 : -1));
});

window.addEventListener('hashchange', () => {
  Object.assign(ui, { cell: null, relStage: null, zoom: null });
  loadGamesIfShown();
  render();
});
// Esc closes whatever is open on top: the eyes-only curtain, a Relations popover or sheet, pickers, the game menu
window.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  const open = ['zoom', 'peek', 'cell', 'relStage', 'addHostage', 'reassign', 'tracksEdit', 'trackPick', 'maesterPick', 'pickWinner', 'redLoans', 'draft', 'menu'].filter((k) => ui[k]);
  if (!open.length) return;
  for (const k of open) ui[k] = ['addHostage', 'reassign', 'tracksEdit', 'maesterPick', 'pickWinner', 'redLoans', 'menu'].includes(k) ? false : null;
  render();
});
narrowQuery.addEventListener('change', render);
store.subscribe(render);
// opened (or reloaded) straight at #/games: load the list once the game is there
const loadGamesIfShown = () => { if (route() === 'games' && !store.games) store.loadGames(); };

store.init().then(loadGamesIfShown).catch((e) => {
  const hint = API_BASE
    ? `Could not reach the EPIC Overview server at ${escapeHtml(API_BASE)}. It may be waking up: reload in a moment.`
    : 'Could not reach the EPIC Overview server. Start it with Start-EpicOverview.cmd and reload.';
  app.innerHTML = `<p style="padding:20px;font-size:18px">${hint} (${escapeHtml(e.message)})</p>`;
});
