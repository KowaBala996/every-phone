// --widths must name the exact widths, and must stay quiet on pages that are fine.
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import { check, SCREENS, TABLETS } from '../src/index.js';
import { photograph } from '../src/phone.js';
import { toRanges } from '../src/widths.js';

const page = (name) => pathToFileURL(fileURLToPath(new URL(`./pages/${name}.html`, import.meta.url))).href;
const one = SCREENS.filter((s) => s.width === 390);

describe('widths', { concurrency: 2 }, () => {
  const EXPECTED = {
    '00-clean': [],
    '11-foldable': ['sideways-scroll 640-767'],
    '18-narrow-band': ['sideways-scroll 1001-1006'],
    '19-slow-change': [],
  };
  for (const [name, expected] of Object.entries(EXPECTED)) {
    test(name, async () => {
      const { widths } = await check(page(name), { screens: one, widths: true });
      assert.deepEqual(widths.map((w) => `${w.rule} ${w.from}-${w.to}`), expected);
    });
  }
  test('a page without a viewport tag has no widths to look for', async () => {
    assert.equal((await check(page('07-no-viewport'), { screens: one, widths: true })).widths, null);
  });
  test('tablets: a clean page is clean', async () => {
    const { problems, screens } = await check(page('00-clean'), { screens: TABLETS });
    assert.deepEqual(problems, []);
    assert.equal(screens.length, TABLETS.length);
    assert.ok(screens.every((s) => !s.error));
  });
});

test('a picture that fails once is taken again, and one that always fails is an error', async () => {
  let calls = 0;
  const flaky = { screenshot: async () => { calls++; if (calls === 1) throw new Error('Unable to capture screenshot'); return 'picture'; } };
  assert.equal(await photograph(flaky, {}), 'picture');
  await assert.rejects(photograph({ screenshot: async () => { throw new Error('broken'); } }, {}), /broken/);
});

test('a problem that stops and comes back makes two ranges', () => {
  const f = { rule: 'cut-off', selector: 'a', detail: '' };
  const seen = new Map([[1, 1], [2, 1], [3, 0], [4, 1]].map(([w, on]) => [w, new Map(on ? [['k', f]] : [])]));
  assert.deepEqual(toRanges(seen).map((r) => [r.from, r.to]), [[1, 2], [4, 4]]);
});
