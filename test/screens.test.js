// The device list: every entry must be complete, upright, and different enough from the others to be worth the time.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chooseScreens, DEVICES, GROUPS, parseScreens, SCREENS, screensOf, sizeOf, SOURCES, TABLETS } from '../src/screens.js';

const sizes = (list) => list.map(sizeOf);

test('every device has complete and sensible details', () => {
  for (const d of DEVICES) {
    assert.ok(d.name && Number.isInteger(d.width) && Number.isInteger(d.height), d.name);
    assert.ok(d.width < d.height, `${d.name} is not upright`);
    assert.ok(d.dpr >= 1.5 && d.dpr <= 4, `${d.name}: ${d.dpr}`);
    assert.ok(SOURCES[d.source], `${d.name} has no source`);
    assert.ok(Object.keys(d.models).length && Object.keys(d.models).every((b) => ['apple', 'samsung', 'google', 'android'].includes(b)), d.name);
    assert.ok(Object.values(d.models).every((list) => list.length), d.name);
    assert.ok(d.fold === undefined || ['open', 'closed'].includes(d.fold), d.name);
    // Physical pixels typed in by mistake would be far outside these.
    assert.ok(d.tablet ? d.width >= 700 && d.width <= 1100 : d.width >= 320 && d.width <= 720, `${d.name}: ${d.width}`);
  }
});

test('no size is there twice, or almost twice', () => {
  for (const [i, a] of DEVICES.entries()) {
    for (const b of DEVICES.slice(i + 1)) assert.ok(Math.abs(a.width - b.width) > 1 || Math.abs(a.height - b.height) > 8, `${a.name} and ${b.name}`);
  }
  assert.equal(new Set(DEVICES.map((d) => d.name)).size, DEVICES.length);
  const models = DEVICES.filter((d) => !d.fold).flatMap((d) => Object.values(d.models).flat());
  assert.deepEqual(models.filter((m, i) => models.indexOf(m) !== i), []);
});

test('sideways is the same screen turned', () => {
  const all = screensOf('all-devices');
  assert.equal(all.length, DEVICES.length * 2);
  for (const d of DEVICES) assert.ok(all.some((s) => s.name === `${d.name}, sideways` && s.width === d.height && s.height === d.width && !!s.tablet === !!d.tablet), d.name);
});

test('every foldable is there closed and open', () => {
  const states = {};
  for (const d of DEVICES.filter((x) => x.fold)) for (const m of Object.values(d.models).flat()) (states[m] ??= []).push(d.fold);
  assert.ok(Object.keys(states).length >= 3);
  for (const [model, list] of Object.entries(states)) assert.deepEqual(list.sort(), ['closed', 'open'], model);
});

test('a check without options is still 15 screens, ten upright and five sideways', () => {
  assert.equal(SCREENS.length, 15);
  assert.ok(SCREENS.every(Boolean));
  assert.equal(SCREENS.filter((s) => s.height > s.width).length, 10);
  assert.deepEqual(chooseScreens(), SCREENS);
});

test('groups', () => {
  assert.deepEqual(sizes(chooseScreens({ tablets: true })), sizes([...SCREENS, ...TABLETS]));
  assert.deepEqual(sizes(chooseScreens({ apple: true })), sizes(screensOf('apple')));
  assert.ok(!sizes(chooseScreens({ apple: true })).includes('360x800'));
  for (const brand of ['samsung', 'google']) for (const size of sizes(screensOf(brand))) assert.ok(sizes(screensOf('android')).includes(size), size);
  assert.ok(chooseScreens({ android: true }).every((s) => !s.tablet));
  // The same size from two groups is checked once.
  const both = sizes(chooseScreens({ samsung: true, google: true, foldables: true }));
  assert.equal(new Set(both).size, both.length);
  assert.deepEqual(sizes(chooseScreens({ screens: '390x844,500x500' })), ['390x844', '500x500']);
  assert.equal(chooseScreens({ screens: '390x844', tablets: true }).length, 1 + TABLETS.length);
  assert.equal(chooseScreens({ 'all-devices': true }).length, DEVICES.length * 2);
  assert.ok(Object.keys(GROUPS).every((group) => screensOf(group).length));
});

test('a known size gets its name', () => {
  assert.deepEqual(parseScreens('951x669, 123x456').map((s) => s.name), ['iPhone Duo, open, sideways', '123 × 456']);
});

test('--foldables works as a command', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const r = spawnSync(process.execPath, ['bin/every-phone.js', 'test/pages/00-clean.html', '--foldables', '--no-picture', '--json'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).screens.map((s) => sizeOf(s)).sort(), sizes(screensOf('foldables')).sort());
});

test('the numbers in the README are right', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const group of Object.keys(GROUPS)) {
    const screens = screensOf(group).length;
    assert.ok(readme.includes(`| \`--${group}\` | ${screens / 2} | ${screens} |`), `${group}: ${screens / 2} sizes, ${screens} screens`);
  }
});
