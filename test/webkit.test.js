// --webkit must find what only Safari's engine shows. On a computer without WebKit these tests are skipped, but never on GitHub.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser } from '../src/browser.js';
import { compareRuns } from '../src/compare.js';
import { check, DEVICES, pack, unpack } from '../src/index.js';
import { openPhone } from '../src/phone.js';
import { chooseScreens, parseScreens, sizeOf } from '../src/screens.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const page = (name) => pathToFileURL(path.join(root, `test/pages/${name}.html`)).href;
const run = (args, env = {}) => spawnSync(process.execPath, [path.join(root, 'bin/every-phone.js'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } });
const rulesOf = (problems) => [...new Set(problems.map((p) => p.rule))].sort();

let browser = null;
let missing = '';
try { browser = await openBrowser('webkit'); } catch (error) { missing = error.message; }
if (process.env.CI) test('WebKit is there on GitHub', () => assert.equal(missing, ''));

describe('in WebKit', { skip: browser ? false : missing, concurrency: 2 }, () => {
  before(() => assert.ok(browser));
  after(() => browser?.close());
  const screens = parseScreens('390x844,667x375');

  test('a problem that only WebKit shows', async () => {
    const [inWebkit, inChrome] = await Promise.all([check(page('20-webkit-only'), { screens, browser, picture: false }), check(page('20-webkit-only'), { screens, picture: false })]);
    assert.deepEqual([inWebkit.engine, rulesOf(inWebkit.problems)], ['webkit', ['sideways-scroll']]);
    assert.deepEqual([inChrome.engine, inChrome.problems], ['chrome', []]);
  });
  for (const [name, rules] of Object.entries({ '00-clean': [], '04-input-14': ['input-zoom'], '09-menu-tall': ['unreachable'], '12-cover': ['covered'], '15-menu-locks-page': [], '21-low-contrast': ['low-contrast'], '22-no-name': ['no-name'], '23-readable': [], '24-menu-faint': ['low-contrast', 'no-name'], '25-dialog-tall': ['unreachable'], '26-dialog-field': ['input-zoom'], '27-tab-wide': ['sideways-scroll'], '28-dialog-good': [] })) {
    test(name, async () => {
      const result = await check(page(name), { screens, browser, picture: name === '00-clean' });
      assert.deepEqual(result.screens.filter((s) => s.error), []);
      assert.deepEqual(rulesOf(result.problems), rules);
      if (result.picture) assert.equal(result.picture.subarray(1, 4).toString(), 'PNG');
    });
  }
  test('the page is told that this is an iPhone or an iPad', async () => {
    const agent = async (screen) => {
      const { page: tab, context } = await openPhone(browser, page('00-clean'), screen, 30000);
      try { return await tab.evaluate(() => navigator.userAgent); } finally { await context.close(); }
    };
    assert.match(await agent({ width: 390, height: 844 }), /iPhone.*Version\/\d+.*Mobile.*Safari/);
    assert.match(await agent({ width: 820, height: 1180, tablet: true }), /^Mozilla\/5\.0 \(Macintosh.*Version\/\d+.*Safari/);
  });
});

test('WebKit gets the sizes of iPhones and iPads', () => {
  const apple = new Set(DEVICES.filter((d) => d.models.apple).flatMap((d) => [`${d.width}x${d.height}`, `${d.height}x${d.width}`]));
  for (const options of [{}, { tablets: true }, { foldables: true }, { apple: true }, { 'all-devices': true }]) {
    const chosen = chooseScreens({ webkit: true, ...options }).map(sizeOf);
    assert.ok(chosen.length && chosen.every((size) => apple.has(size)), JSON.stringify(options));
  }
  assert.deepEqual(chooseScreens({ webkit: true, screens: '360x800' }).map(sizeOf), ['360x800']);
  assert.throws(() => chooseScreens({ webkit: true, android: true }), /iPhones and iPads/);
});

test('a check in Chrome is not compared with one in WebKit', () => {
  const one = (engine) => ({ url: 'https://example.com', page: 'example.com', engine, menus: true, breaks: null, results: [{ name: 'Phone', width: 390, height: 844, findings: [], error: null, shot: null }] });
  assert.throws(() => compareRuns(one('chrome'), one('webkit')), /in Chrome and this one in WebKit/);
  assert.equal(unpack(pack(one('webkit'))).engine, 'webkit');
  // Files saved before 0.6 do not say it, and were all made in Chrome.
  const { engine, ...old } = JSON.parse(pack(one('chrome')));
  assert.equal(engine, 'chrome');
  assert.equal(unpack(JSON.stringify(old)).engine, 'chrome');
});

test('without WebKit it says how to get it', () => {
  const r = run(['test/pages/00-clean.html', '--webkit', '--no-picture'], { PLAYWRIGHT_BROWSERS_PATH: path.join(tmpdir(), 'every-phone-no-browsers') });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /npx every-phone --install-webkit/);
});
