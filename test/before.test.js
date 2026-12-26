// --save and --before: a comparison must never call something fixed that was only not looked at.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compare, compareRuns, compareWidths } from '../src/compare.js';
import { openBrowser } from '../src/browser.js';
import { pack, unpack } from '../src/index.js';
import { drawSheet } from '../src/picture.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(path.join(tmpdir(), 'every-phone-before-'));
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const run = (...args) => spawnSync(process.execPath, [path.join(root, 'bin/every-phone.js'), ...args], { cwd: root, encoding: 'utf8' });

const finding = (rule, detail = '', selector = 'body > main > p', more = {}) => ({ rule, detail, selector, ...more });
const screen = (width, findings = [], error = null) => ({ name: `Phone ${width}`, width, height: 800, findings, error, shot: null });
const check = (results, more = {}) => ({ url: 'https://example.com', page: 'example.com', date: new Date(), menus: true, breaks: null, results, ...more });
const rules = (list) => list.map((p) => p.rule);

test('save, change the page, compare: fixed, new, and one picture', () => {
  const [saved, out, report] = ['before.json', 'both.png', 'both.html'].map((name) => path.join(dir, name));
  const first = run('test/pages/01-wide-box.html', '--screens', '375x667,390x844', '--no-picture', '--save', saved);
  assert.equal(first.status, 1, first.stderr);
  assert.ok(!readFileSync(saved, 'utf8').includes('test/pages'), 'a folder name was saved');

  const second = run('test/pages/04-input-14.html', '--screens', '375x667,390x844', '--before', saved, '--out', out, '--report', report, '--json');
  assert.equal(second.status, 1, second.stderr);
  const { comparison } = JSON.parse(second.stdout);
  assert.deepEqual([rules(comparison.fixed), rules(comparison.new), comparison.left], [['sideways-scroll'], ['input-zoom'], []]);
  assert.deepEqual(comparison.screens, { compared: 2, goodBefore: 0, goodAfter: 0 });
  assert.equal(readFileSync(out).subarray(1, 4).toString(), 'PNG');
  assert.match(readFileSync(report, 'utf8'), /What changed[\s\S]*1 fixed[\s\S]*1 new/);
});

test('a page or an address can be the one before', () => {
  const r = run('test/pages/00-clean.html', '--screens', '375x667', '--before', 'test/pages/04-input-14.html', '--no-picture');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /✓ 1 fixed\s+iPhones zoom in[\s\S]*0 before, 1 now, of 1 compared/);
});

test('what cannot be compared: exit 2 and a plain message', () => {
  const missing = run('test/pages/00-clean.html', '--before', path.join(dir, 'none.json'));
  assert.deepEqual([missing.status, /There is no .*none\.json/.test(missing.stderr)], [2, true]);
  const wrong = path.join(dir, 'wrong.json');
  writeFileSync(wrong, '{"name":"something else"}');
  assert.match(run('test/pages/00-clean.html', '--before', wrong).stderr, /not a file saved by every-phone/);
  assert.equal(run('test/pages/00-clean.html', '--before', 'http://127.0.0.1:9', '--screens', '375x667').status, 2);
  assert.equal(run('test/pages/00-clean.html', '--watch', '--save', path.join(dir, 'w.json')).status, 2);
  assert.ok(!existsSync(path.join(dir, 'w.json')));
});

test('a screen that did not load is not a fix', () => {
  const before = check([screen(320, [finding('input-zoom')]), screen(360, [finding('small-text')])]);
  const result = compareRuns(before, check([screen(320, [], 'the page took too long to load.'), screen(360, [finding('small-text')])]));
  assert.deepEqual([result.fixed, result.added, rules(result.left), result.skipped], [[], [], ['small-text'], 1]);
  assert.throws(() => compareRuns(before, check([screen(412)])), /nothing to compare/);
});

test('menu problems count only when menus were opened both times', () => {
  const before = check([screen(320, [finding('unreachable', '"Sign out"', 'nav > a', { menu: 'Menu' })])]);
  assert.equal(compareRuns(before, check([screen(320)])).fixed.length, 1);
  assert.equal(compareRuns(before, check([screen(320)], { menus: false })).fixed.length, 0);
});

test('what an older version did not look for is not new', () => {
  const now = check([screen(320, [finding('low-contrast'), finding('input-zoom')])]);
  const { rules: looked, ...old } = JSON.parse(pack(check([screen(320)])));
  assert.ok(looked.includes('low-contrast'));
  const result = compareRuns(unpack(JSON.stringify(old)), now);
  assert.deepEqual([rules(result.added), result.unseen, result.good], [['input-zoom'], ['low-contrast', 'no-name'], { before: 1, after: 0 }]);
  // Before 0.9 nobody looked into dialogs and tabs.
  const { opens, ...before09 } = JSON.parse(pack(check([screen(320)])));
  const inside = check([screen(320, [finding('input-zoom', '"Name" uses 13px text', 'dialog > input', { menu: 'Write to us', kind: 'dialog' })])], { opens });
  const earlier = compareRuns(unpack(JSON.stringify(before09)), inside);
  assert.deepEqual([opens, earlier.added, earlier.unseen], [['menu', 'tab', 'dialog'], [], ['menus, tabs and dialogs']]);
  assert.equal(compareRuns(unpack(pack(check([screen(320)]))), inside).added[0].kind, 'dialog');
  const same = compareRuns(unpack(pack(check([screen(320)]))), now);
  assert.deepEqual([rules(same.added).sort(), same.unseen], [['input-zoom', 'low-contrast'], []]);
});

test('the same problem is not called fixed and new', () => {
  const p = (rule, detail, selector, screens = ['320x800']) => ({ rule, detail, selector, screens });
  // A new box around the button.
  const boxed = compare([p('tap-tiny', '"Pay" is 20 × 20', 'body > main > button.pay')], [p('tap-tiny', '"Pay" is 22 × 20', 'body > main > div.box > button.pay')]);
  assert.deepEqual([boxed.fixed, boxed.added, boxed.left.length], [[], [], 1]);
  // Still too wide, now because of something else.
  const wide = compare([p('sideways-scroll', '82px wider', 'table', ['320x800', '360x800'])], [p('sideways-scroll', '9px wider', 'img')]);
  assert.deepEqual([wide.fixed, wide.added, wide.left[0].screens, wide.left[0].screensBefore], [[], [], ['320x800'], ['320x800', '360x800']]);
  // An advert with other words.
  const advert = compare([p('small-text', '"Buy tea" is 11px', 'div.ad > span')], [p('small-text', '"Buy hats" is 11px', 'div.ad > span')]);
  assert.deepEqual([advert.fixed, advert.added, advert.left.length], [[], [], 1]);
  // Without a selector only the words can tell two problems apart.
  assert.equal(compare([p('home-bar', '"Buy"', '')], [p('home-bar', '"Sell"', '')]).fixed.length, 1);
  // Another button with the same kind of problem is new.
  assert.equal(compare([], [p('tap-tiny', '"Buy" is 20 × 20', 'body > button')]).added.length, 1);
});

test('widths: only the pixels that changed', () => {
  const b = (from, to, rule = 'sideways-scroll') => ({ rule, from, to });
  assert.deepEqual(compareWidths([b(320, 400), b(700, 710)], [b(390, 405)]), { fixed: [b(320, 389), b(700, 710)], added: [b(401, 405)] });
  assert.deepEqual(compareWidths([b(320, 400)], [b(320, 400)]), { fixed: [], added: [] });
});

test('a picture that would be too tall for Chrome is drawn smaller, and is complete', async () => {
  const browser = await openBrowser();
  try {
    const height = async (h) => (await drawSheet(browser, `<!doctype html><body style="margin:0;width:400px;height:${h}px">`)).readUInt32BE(20);
    assert.equal(await height(1000), 1500);
    const tall = await height(20000);
    assert.ok(tall > 15000 && tall <= 16000, String(tall));
  } finally { await browser.close(); }
});

test('a saved check comes back the same, and a harmful file is refused', () => {
  const original = check([{ ...screen(320, [finding('input-zoom', '"Name" uses 13px text')]), shot: Buffer.from('picture') }], { breaks: [{ rule: 'cut-off', from: 320, to: 330 }] });
  const back = unpack(pack(original));
  assert.deepEqual([back.results[0].findings, back.results[0].shot.toString(), back.breaks, back.page], [original.results[0].findings, 'picture', original.breaks, 'example.com']);
  const data = JSON.parse(pack(original));
  assert.throws(() => unpack(JSON.stringify({ ...data, screens: [{ ...data.screens[0], width: '1px;"><script>' }] })), /not a file saved/);
  assert.deepEqual(unpack(JSON.stringify({ ...data, screens: [{ ...data.screens[0], findings: [finding('constructor'), finding('from-the-future')] }] })).results[0].findings, []);
  assert.throws(() => unpack(JSON.stringify({ ...data, everyPhone: 3 })), /newer every-phone/);
  for (const text of ['', 'null', '[]', '{"everyPhone":1}']) assert.throws(() => unpack(text), /not a file saved/);
});
