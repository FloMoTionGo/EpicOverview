// Shared by the view tests: a rendered screen is text without holes.
import assert from 'node:assert/strict';

const HOLE = /undefined|NaN|\[object Object\]/;
export function clean(html, where) {
  assert.equal(typeof html, 'string');
  const text = html.replace(/="[^"]*"/g, '');
  const at = text.search(HOLE);
  if (at >= 0) assert.fail(`${where}: ${text.slice(Math.max(0, at - 60), at + 60)}`);
  return html;
}
