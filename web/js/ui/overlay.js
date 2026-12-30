// What lies over the screens: the short pop-up after a tap, and yes/no questions.
// Both live outside #app, so a re-render (a change from another device) doesn't close them.
import { esc, BAR } from './kit.js';

export const POPUP_MS = 1000;      // how long a tap blocks every other button
const READ_MS = 600;               // ... and at least this long after the answer, so a slow one can be read

const wait = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
let popup = null;                  // the pop-up on screen; while there is one, every other tap is ignored
let dialog = null;

const element = (tag, props) => document.body.appendChild(Object.assign(document.createElement(tag), props));

function show(icon, title, lines = []) {
  popup.innerHTML = `<div class="k-pop" role="status"><span class="k-pop-icon">${icon}</span>`
    + `<div style="min-width:0"><div class="k-pop-title">${esc(title)}</div>${lines.map((t) => `<div class="k-pop-line">${esc(t)}</div>`).join('')}</div></div>`;
}
const CHECK = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#a9cf7f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7"/></svg>';
const CROSS = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#f0a090" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// Run `work` behind the pop-up. work() -> { ok, title?, lines? }; the pop-up says what was saved, or why not.
// A tap while one is up does nothing: that is the point.
export async function withPopup(work) {
  if (popup) return false;
  popup = element('div', { className: 'k-popback' });
  const started = Date.now();
  show('<span class="k-spin"></span>', 'Saving…');
  try {
    const result = await work().catch((e) => {
      console.error(e);
      return { ok: false, title: 'Something went wrong', lines: ['Look in the Log before you tap again.'] };
    });
    if (result.quiet) return result.ok;                            // nothing to say: a question follows
    show(result.ok ? CHECK : CROSS, result.title || (result.ok ? 'Saved' : 'Not saved'), result.lines);
    await wait(Math.max(started + POPUP_MS, Date.now() + READ_MS) - Date.now());
    return result.ok;
  } finally {
    popup.remove();
    popup = null;
  }
}

// Taps, and Enter or Space on a button that still has the focus, reach nothing while the pop-up is there.
if (typeof window !== 'undefined') {
  window.addEventListener('click', (ev) => { if (popup) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);
}

// A question with OK and Cancel -> true or false. Esc is Cancel. The browser keeps the focus inside.
export function ask({ title, text, items = [], ok = 'OK', cancel = 'Cancel' }) {
  if (dialog) dialog.close();
  const d = dialog = element('dialog', { className: 'k-ask' });
  d.setAttribute('aria-labelledby', 'k-ask-title');
  d.innerHTML = `<h2 id="k-ask-title">${esc(title)}</h2><p>${esc(text)}</p>`
    + (items.length ? `<ul tabindex="0" aria-label="Actions">${items.map((i) => `<li><span style="font:600 14px ${BAR};color:#b9a88a">${esc(i.where)}</span> ${esc(i.text)}</li>`).join('')}</ul>` : '')
    + `<div class="k-ask-buttons"><button type="button" value="" autofocus>${esc(cancel)}</button><button type="button" value="ok" class="k-ask-ok">${esc(ok)}</button></div>`;
  return new Promise((resolve) => {
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) d.close(b.value); });
    d.addEventListener('close', () => { d.remove(); if (dialog === d) dialog = null; resolve(d.returnValue === 'ok'); });
    d.showModal();
  });
}
