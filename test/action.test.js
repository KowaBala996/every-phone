// The GitHub Action, run the way GitHub does it: two commands that get everything from the environment.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { code, notice, words } from '../action/words.js';
import { title } from '../src/text.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(path.join(tmpdir(), 'every-phone-action-'));
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(GITHUB|EVERY_PHONE)_/.test(key)));
const run = (file, env) => new Promise((done) => {
  const child = spawn(process.execPath, [path.join(root, 'action', file)], { cwd: root, env: { ...clean, RUNNER_TEMP: dir, ...env } });
  let out = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { out += data; });
  child.on('close', (status) => done({ status, out }));
});
const temp = (name, text = '') => { const file = path.join(mkdtempSync(path.join(dir, 't-')), name); writeFileSync(file, text); return file; };
const checked = async (env) => {
  const file = temp('output');
  const { status, out } = await run('check.js', { GITHUB_OUTPUT: file, EVERY_PHONE_OPTIONS: '--screens 375x667', EVERY_PHONE_WAIT: '0', ...env });
  assert.equal(status, 0, out);
  const outputs = Object.fromEntries(readFileSync(file, 'utf8').trim().split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
  return { ...outputs, ...JSON.parse(readFileSync(outputs.result, 'utf8')), file: outputs.result };
};
const listen = async (answer) => {
  const server = createServer(answer);
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return { server, address: `http://127.0.0.1:${server.address().port}` };
};

describe('the check', { concurrency: 3 }, () => {
  test('a page with an error: the step fails, and the summary says why', async () => {
    const result = await checked({ EVERY_PHONE_URL: 'test/pages/04-input-14.html' });
    assert.deepEqual([result.errors, result.warnings, result.code, result.name], ['1', '0', 1, 'every-phone-04-input-14']);
    assert.ok(existsSync(result.picture) && existsSync(result.report));
    const summary = temp('summary');
    const said = await run('say.js', { EVERY_PHONE_RESULT: result.file, GITHUB_STEP_SUMMARY: summary, EVERY_PHONE_PICTURE: 'https://github.com/a/b/actions/runs/1/artifacts/2' });
    assert.equal(said.status, 1);
    assert.match(said.out, /^::error title=every-phone::iPhones zoom in/m);
    assert.match(readFileSync(summary, 'utf8'), /✗ every-phone: 0 of 1 screen without errors[\s\S]*\[Picture\]\(https:\/\/github\.com\/a\/b/);
  });
  test('a page without errors passes', async () => {
    const result = await checked({ EVERY_PHONE_URL: 'test/pages/00-clean.html', EVERY_PHONE_NAME: 'home page' });
    assert.deepEqual([result.errors, result.code, result.name], ['0', 0, 'home-page']);
    assert.equal((await run('say.js', { EVERY_PHONE_RESULT: result.file })).status, 0);
  });
  test('it waits for a server that is still starting', async () => {
    const spare = await listen(() => {});
    const { port } = spare.server.address();
    await new Promise((done) => { spare.server.close(done); });
    const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(readFileSync(path.join(root, 'test/pages/00-clean.html'))));
    setTimeout(() => server.listen(port, '127.0.0.1'), 2500);
    try {
      const result = await checked({ EVERY_PHONE_URL: `http://127.0.0.1:${port}/shop/tea?key=a-very-long-secret-key`, EVERY_PHONE_WAIT: '40' });
      assert.deepEqual([result.message, result.code, result.name], ['', 0, 'every-phone-shop-tea']);
      assert.ok(!words(result).includes('secret'));
    } finally { server.close(); server.closeAllConnections(); }
  });
  test('what cannot be checked fails with a plain message', async () => {
    for (const [env, message] of [
      [{ EVERY_PHONE_URL: 'http://127.0.0.1:9' }, /Nothing answered at 127\.0\.0\.1:9 within 0 seconds/],
      [{ EVERY_PHONE_URL: '' }, /Give the action a page/],
      [{ EVERY_PHONE_URL: 'test/pages/00-clean.html', EVERY_PHONE_OPTIONS: '--out x.png' }, /Leave --out out/],
      [{ EVERY_PHONE_URL: 'test/pages/00-clean.html', EVERY_PHONE_OPTIONS: '--nonsense' }, /nonsense/],
      [{ EVERY_PHONE_URL: 'test/pages/00-clean.html', EVERY_PHONE_WAIT: 'soon' }, /number of seconds/],
    ]) {
      const result = await checked(env);
      assert.match(result.message, message);
      const said = await run('say.js', { EVERY_PHONE_RESULT: result.file });
      assert.equal(said.status, 1);
      assert.match(said.out, message);
    }
  });
});

const problem = (more = {}) => ({ rule: 'input-zoom', level: 'error', title: 'iPhones zoom', detail: '"Name" uses 13px text', selector: 'input', screens: ['320x568'], fix: 'Use 16px.', ...more });
const result = (problems, more = {}) => ({ name: 'every-phone', url: 'http://localhost:3000/', code: 1, message: '', data: { problems, screens: [{ name: 'A', width: 320, height: 568, error: null }, { name: 'B', width: 360, height: 800, error: null }] }, ...more });

test('the words of a page stay words', () => {
  const nasty = '"`x` ``` @someone <img src=x onerror=1> --> [a](http://b)\n::error::no" is 20 × 20';
  assert.equal(code(nasty), '```` "`x` ``` @someone <img src=x onerror=1> --> [a](http://b) ::error::no" is 20 × 20 ````');
  const line = words(result([problem({ detail: nasty, selector: 'a`b' })])).split('\n').find((l) => l.includes('@someone'));
  assert.equal(line, `- ${code(nasty)} \`\` a\`b \`\` on 320x568`);
  assert.equal(notice('error', '5%\n::warning::x'), '::error title=every-phone::5%25%0A::warning::x');
  assert.ok(!words(result([]), { picture: 'https://x.y/) [click](http://evil' }).includes('evil'));
  // Whatever happens, the text fits in a comment.
  const long = words(result(Array.from({ length: 900 }, (_, i) => problem({ rule: `r${i}`, detail: 'x'.repeat(100) }))));
  assert.ok(long.length < 65000 && /The rest is in the report/.test(long) && long.endsWith('</sub>'));
});

test('keys and passwords in an address are not shown', () => {
  assert.equal(title('https://me:pass@shop.test/tea?page=2&key=0123456789abcdef0123'), 'shop.test/tea?page=2&key=…');
  assert.equal(title('https://shop.test/@me/tea/'), 'shop.test/@me/tea');
});

test('one comment, which is changed the next time', async () => {
  let comments = [];
  let status = 200;
  const asked = [];
  const { server, address } = await listen(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    asked.push(`${request.method} ${request.url.split('?')[0]} ${request.headers.authorization}`);
    if (request.method === 'POST') comments.push({ id: 7, user: { type: 'Bot' }, body: JSON.parse(body).body });
    if (request.method === 'PATCH') comments.find((c) => c.id === 7).body = JSON.parse(body).body;
    response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(request.method === 'GET' ? comments : {}));
  });
  const event = temp('event.json', JSON.stringify({ pull_request: { number: 5, head: { sha: 'abcdef1234567' } } }));
  const say = (data, env = {}) => run('say.js', { EVERY_PHONE_RESULT: temp('result.json', JSON.stringify(data)), EVERY_PHONE_COMMENT: 'true', EVERY_PHONE_TOKEN: 'secret', GITHUB_EVENT_PATH: event, GITHUB_REPOSITORY: 'a/b', GITHUB_API_URL: address, ...env });
  try {
    comments = [{ id: 1, user: { type: 'User' }, body: words(result([])) }]; // a person who copied the text of a comment
    assert.equal((await say(result([problem()]))).status, 1);
    assert.deepEqual([comments.length, comments[1].id, /iPhones zoom[\s\S]*Checked at abcdef1/.test(comments[1].body)], [2, 7, true]);
    assert.equal((await say(result([], { code: 0 }))).status, 0);
    assert.match(comments[1].body, /✓ every-phone: 2 of 2 screens/);
    assert.deepEqual(asked, ['GET /repos/a/b/issues/5/comments Bearer secret', 'POST /repos/a/b/issues/5/comments Bearer secret', 'GET /repos/a/b/issues/5/comments Bearer secret', 'PATCH /repos/a/b/issues/comments/7 Bearer secret']);
    // Not allowed, or not a pull request: the result still counts.
    status = 403;
    const refused = await say(result([], { code: 0 }));
    assert.deepEqual([refused.status, /::warning.*pull-requests: write/.test(refused.out), refused.out.includes('secret')], [0, true, false]);
    assert.match((await say(result([]), { GITHUB_EVENT_PATH: temp('push.json', '{}') })).out, /not for a pull request/);
  } finally { server.close(); }
});
