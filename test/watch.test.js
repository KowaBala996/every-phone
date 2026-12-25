// --watch must notice a fix and a new problem, and must not run again because of the files it writes itself.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check, SCREENS } from '../src/index.js';
import { compare } from '../src/compare.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(path.join(root, `test/pages/${name}.html`), 'utf8');

test('--watch reports a fix, then a new problem, and ignores its own files', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'every-phone-watch-'));
  const file = path.join(dir, 'page.html');
  writeFileSync(file, read('04-input-14'));
  const child = spawn(process.execPath, [path.join(root, 'bin/every-phone.js'), file, '--watch', '--screens', '390x844', '--out', path.join(dir, 'p.png'), '--report', path.join(dir, 'r.html')]);
  let stopped = false;
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const rounds = () => out.split('Press Ctrl+C').length - 1;
  const until = async (n) => { for (let i = 0; i < 300 && rounds() < n; i++) await new Promise((r) => { setTimeout(r, 100); }); assert.ok(rounds() >= n, out); };
  try {
    await until(1);
    assert.match(out, /iPhones zoom in/);
    await new Promise((r) => { setTimeout(r, 1500); });
    assert.equal(rounds(), 1, 'its own picture and report started another check');
    writeFileSync(file, read('00-clean'));
    await until(2);
    assert.match(out, /page\.html changed[\s\S]*✓ fixed {2}iPhones zoom in/);
    writeFileSync(file, read('01-wide-box'));
    await until(3);
    assert.match(out, /✗ new {4}The page scrolls sideways/);
  } finally {
    const ended = () => child.exitCode !== null || child.signalCode !== null;
    child.kill();
    for (let i = 0; i < 150 && !ended(); i++) await new Promise((r) => { setTimeout(r, 100); });
    stopped = ended();
    child.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  assert.ok(stopped, '--watch kept running after it was told to stop');
});

test('the same problem with another number is not new', () => {
  const p = (detail) => ({ rule: 'sideways-scroll', selector: 'main', detail, screens: ['a'] });
  assert.deepEqual(compare([p('82px wider')], [p('40px wider')]), { fixed: [], added: [], left: [{ ...p('40px wider'), screens: ['a'], screensBefore: ['a'] }] });
});

test('the HTML report has no problems of its own and hides folders', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'every-phone-report-'));
  try {
    const page = pathToFileURL(path.join(root, 'test/pages/14-text-10.html')).href;
    const { report } = await check(page, { report: true, screens: SCREENS.slice(0, 3) });
    assert.ok(!report.includes('test/pages'));
    assert.match(report, /14-text-10\.html/);
    const file = path.join(dir, 'report.html');
    writeFileSync(file, report);
    const { problems, widths } = await check(pathToFileURL(file).href, { widths: true });
    assert.deepEqual([problems, widths], [[], []]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
