// Every page in test/pages has exactly one planted problem, except the clean ones (00, 15, 17, 23, 28, 29 and 30) and 24, which has two. A page must report its own
// problem on the right screens, and nothing else.
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import { openBrowser } from '../src/browser.js';
import { check, SCREENS } from '../src/index.js';
import { inspect } from '../src/inspect.js';
import { openPhone, tap } from '../src/phone.js';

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
  '21-low-contrast': { 'low-contrast': all },
  '22-no-name': { 'no-name': upTo(600) },
  '23-readable': {},
  '24-menu-faint': { 'low-contrast': all, 'no-name': all },
  '25-dialog-tall': { unreachable: ['568x320', '667x375', '800x360'] },
  '26-dialog-field': { 'input-zoom': all },
  '27-tab-wide': { 'sideways-scroll': upTo(516) },
  '28-dialog-good': {},
  '29-tap-area': {},
  '30-menu-long': {},
};

describe('planted problems', { concurrency: 3 }, () => {
  for (const [name, expected] of Object.entries(EXPECTED)) {
    test(name, async () => {
      const { problems, screens, unopened } = await check(pathToFileURL(fileURLToPath(new URL(`./pages/${name}.html`, import.meta.url))).href);
      assert.deepEqual([screens.filter((s) => s.error), unopened], [[], undefined]);
      assert.deepEqual([...new Set(problems.map((p) => p.rule))].sort(), Object.keys(expected).sort(), JSON.stringify(problems, null, 1));
      for (const [rule, sizes] of Object.entries(expected)) {
        const got = [...new Set(problems.filter((p) => p.rule === rule).flatMap((p) => p.screens))].sort();
        if (sizes) assert.deepEqual(got, [...sizes].sort());
        else assert.ok(got.includes('667x375') && !got.includes('390x844'), got.join());
      }
    });
  }
});

test('what is said about contrast and names', async () => {
  const one = async (name) => (await check(pathToFileURL(fileURLToPath(new URL(`./pages/${name}.html`, import.meta.url))).href, { screens: SCREENS.slice(0, 1), picture: false })).problems.map(({ detail, level, menu }) => [detail, level, menu]);
  // The numbers are those of the WCAG formula: 21:1 for black on white, 2.84:1 for #999 on white.
  assert.deepEqual(await one('21-low-contrast'), [['"Picked this morning" is 2.8:1 and needs 4.5:1 (#999999 on #ffffff)', 'warning', undefined]]);
  assert.deepEqual(await one('24-menu-faint'), [['"Green tea" is 2.3:1 and needs 4.5:1 (#aaaaaa on #ffffff)', 'warning', 'Menu'], ['a button with only a picture in it', 'warning', 'Menu']]);
});

test('contrast of see-through text, new colour formats and layers', async () => {
  const body = '<p style="opacity:.4">Half gone</p><p style="color:oklch(0.75 0 0)">New format</p><div style="background:#000"><div style="background:rgba(255,255,255,.5)"><p style="color:#fff">On two layers</p></div></div><p style="color:#767676">Just enough</p><p style="color:#777">Just too little</p>';
  const url = `data:text/html,${encodeURIComponent(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><style>p{font:16px sans-serif}</style><body>${body.replace('style="opacity:.4"', 'class="o"')}<style>.o{opacity:.4}</style>`)}`;
  const { problems } = await check(url, { screens: SCREENS.slice(0, 1), picture: false });
  // 128 is black under half of white, #aeaeae is what oklch(0.75 0 0) is in sRGB, and #999 is black at 40%.
  assert.deepEqual(problems.map((p) => p.detail.replace(/ and needs 4.5:1/, '')).sort(), ['"Half gone" is 2.8:1 (#999999 on #ffffff)', '"Just too little" is 4.4:1 (#777777 on #ffffff)', '"New format" is 2.2:1 (#aeaeae on #ffffff)', '"On two layers" is 3.9:1 (#ffffff on #808080)']);
});

test('a bar at the bottom hides no text from the check, and the page is left as it was', async () => {
  const lines = Array.from({ length: 30 }, (_, i) => `<p id="p${i}" style="color:#999">Line ${i}</p>`).join('');
  const browser = await openBrowser();
  try {
    const { page } = await openPhone(browser, `data:text/html,${encodeURIComponent(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><body>${lines}<div style="position:fixed;left:0;right:0;bottom:0;height:300px;background:#000"></div>`)}`, { width: 390, height: 844 }, 30000);
    const found = await page.evaluate(inspect, { W: 390, H: 844, phase: 'page' });
    // The last lines can never come out from under the bar.
    const seen = found.filter((f) => f.rule === 'low-contrast').map((f) => +f.selector.slice(2));
    assert.ok(seen.length >= 18 && seen.every((n, i) => n === i), seen.join());
    assert.deepEqual(await page.evaluate(() => [document.adoptedStyleSheets.length, window.scrollY]), [0, 0]);
  } finally { await browser.close(); }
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
