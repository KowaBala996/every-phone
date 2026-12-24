import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [path.join(root, 'bin/every-phone.js'), ...args], { cwd: root, encoding: 'utf8' });

test('a page with an error: exit 1, JSON and a picture', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'every-phone-'));
  try {
    const out = path.join(dir, 'result.png');
    const r = run('test/pages/01-wide-box.html', '--screens', '375x667', '--json', '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.equal(JSON.parse(r.stdout).problems[0].rule, 'sideways-scroll');
    assert.equal(JSON.parse(r.stdout).screens[0].findings, 1);
    assert.ok(existsSync(out));
    assert.equal(readFileSync(out).subarray(1, 4).toString(), 'PNG');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a clean page: exit 0', () => assert.equal(run('test/pages/00-clean.html', '--screens', '375x667', '--no-picture').status, 0));
test('a warning alone does not fail', () => assert.equal(run('test/pages/14-text-10.html', '--screens', '375x667', '--no-picture').status, 0));
test('an address that does not answer: exit 2', () => assert.equal(run('http://127.0.0.1:9', '--screens', '375x667', '--no-picture').status, 2));
test('a wrong size and an unknown option: exit 2', () => {
  assert.equal(run('test/pages/00-clean.html', '--screens', 'big').status, 2);
  assert.equal(run('test/pages/00-clean.html', '--nope').status, 2);
  assert.equal(run().status, 2);
});
test('--version and --help', () => {
  assert.match(run('--version').stdout, /^\d+\.\d+\.\d+\s*$/);
  assert.match(run('--help').stdout, /npx every-phone/);
});
