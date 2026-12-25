// Every page in test/pages has exactly one planted problem, except the clean ones (00, 15 and 17). A page must report its own
// problem on the right screens, and nothing else.
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import { check, SCREENS } from '../src/index.js';
import { tap } from '../src/phone.js';

const all = SCREENS.map((s) => `${s.width}x${s.height}`);
const upTo = (width) => all.filter((s) => parseInt(s, 10) <= width);
const EXPECTED = {
  '00-clean': {},
  '01-wide-box': { 'sideways-scroll': upTo(620) },
  '02-only-320': { 'sideways-scroll': ['320x568', '344x882'] },
  '03-hidden-cut': { 'cut-off': upTo(520) },
  '04-input-14': { 'input-zoom': all },
  '05-tap-16': { 'tap-tiny': all },
  '06-tap-32': { 'tap-small': all },
  '07-no-viewport': { 'no-viewport': all },
  '08-notch': { 'home-bar': all },
  '09-menu-tall': { unreachable: null },
  '10-menu-wide': { 'sideways-scroll': upTo(470) },
  '11-foldable': { 'sideways-scroll': ['669x951', '667x375'] },
  '12-cover': { covered: all },
  '13-text-overlap': { 'text-overlap': all },
  '14-text-10': { 'small-text': all },
  '15-menu-locks-page': {},
  '16-menu-under-bar': { covered: null },
  '17-menu-over-bar': {},
};

describe('planted problems', { concurrency: 3 }, () => {
  for (const [name, expected] of Object.entries(EXPECTED)) {
    test(name, async () => {
      const { problems, screens } = await check(pathToFileURL(fileURLToPath(new URL(`./pages/${name}.html`, import.meta.url))).href);
      assert.deepEqual(screens.filter((s) => s.error), []);
      assert.deepEqual([...new Set(problems.map((p) => p.rule))].sort(), Object.keys(expected).sort(), JSON.stringify(problems, null, 1));
      for (const [rule, sizes] of Object.entries(expected)) {
        const got = [...new Set(problems.filter((p) => p.rule === rule).flatMap((p) => p.screens))].sort();
        if (sizes) assert.deepEqual(got, [...sizes].sort());
        else assert.ok(got.includes('667x375') && !got.includes('390x844'), got.join());
      }
    });
  }
});

test('a slow menu button gets more time, and a covered one does not', async () => {
  const button = (free) => {
    const taps = [];
    return { taps, click: async ({ trial }) => { if (trial) throw new Error('Timeout 1500ms exceeded'); taps.push('tap'); }, evaluate: async () => free };
  };
  const [slow, covered] = [button(true), button(false)];
  await tap(slow);
  await assert.rejects(tap(covered), /Timeout/);
  assert.deepEqual([slow.taps, covered.taps], [['tap'], []]);
});
