// Several pages in one check, finding them, and logging in: on a small shop that notes everything it is asked for.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { words } from '../action/words.js';
import { openBrowser } from '../src/browser.js';
import { alike, findPages, follow, tidy } from '../src/discover.js';
import { check, SCREENS } from '../src/index.js';
import { logIn, readSession, writeSession } from '../src/login.js';
import { mergeProblems, nameOf, pathOf, toPages } from '../src/pages.js';
import { onPages } from '../src/say.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(path.join(tmpdir(), 'every-phone-many-'));
const asked = [];
let small = true; // the button in the header is too small
const page = (body, css = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tea</title><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,"><style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 sans-serif;color:#111;background:#fff}main{padding:16px}nav a,li a,p a{display:inline-flex;align-items:center;min-height:48px;min-width:48px;margin-right:12px;color:#111}.x{width:${small ? 30 : 48}px;height:${small ? 30 : 48}px;padding:0}input,.b{height:48px;font-size:16px}${css}</style></head><body><header><button class="x" aria-label="Search">s</button></header><nav><a href="/">Home</a><a href="/products">Teas</a><a href="/about/">About</a><a href="/account">Account</a><a href="/logout">Bye</a><a href="/out">Log out</a><a href="/list.pdf">Price list</a><a href="https://example.com/">Friends</a><a href="/gone">Old page</a></nav><main>${body}</main></body></html>`;
const PAGES = {
  '/': () => page('<h1>Tea shop</h1><section class="hero"><p class="lead">Fresh tea</p></section>'),
  '/about': () => page('<h1>About</h1><article class="story"><h2>Us</h2><blockquote>Tea is good</blockquote></article><div class="wide">Map</div>', '.wide{width:600px;background:#eee}'),
  '/products': () => page(`<h1>Teas</h1><ul class="list">${Array.from({ length: 30 }, (_, i) => `<li class="item"><a href="/products/${i + 1}?utm_source=home">Tea ${i + 1}</a></li>`).join('')}</ul>`),
  '/login': () => page('<h1>Log in</h1><form method="post" action="/login"><label>Name <input name="name"></label><label>Password <input type="password" name="password"></label><button class="b">Go</button></form>'),
  '/account': () => page('<h1>Your account</h1><dl class="data"><dt>Name</dt><dd>Test</dd></dl><p><a href="/account/orders">Orders</a><a href="/account/orders/delete/3">x</a><a href="/account/app">App</a></p>'),
  '/account/orders': () => page('<h1>Orders</h1><table class="orders"><tr><td>1</td><td>Tea</td></tr></table><div class="far">Total</div>', '.far{width:900px;background:#eee}'),
  '/account/app': () => page('<h1>App</h1><section class="app"><output id="who"></output></section><script>who.textContent = sessionStorage.token ? "hello" : "nobody"; if (!sessionStorage.token) document.querySelector("main").insertAdjacentHTML("beforeend", "<div style=\\"width:950px\\">Not known</div>")</script>'),
};
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://x');
  asked.push(`${request.method} ${request.url}`);
  const inside = /name=ok/.test(request.headers.cookie ?? '');
  const send = (status, text, headers = {}) => response.writeHead(status, { 'content-type': 'text/html', ...headers }).end(text);
  if (request.method === 'POST' && pathname === '/login') return send(200, '<script>sessionStorage.token = "t"; location = "/account"</script>', { 'set-cookie': 'name=ok; HttpOnly; Path=/' });
  const product = /^\/products\/\d+$/.test(pathname);
  if (/^\/account/.test(pathname) && !inside) return send(302, '', { location: '/login' });
  if (product) return send(200, page(`<h1>Tea</h1><figure class="photo"></figure><p class="price">5</p><button class="b buy">Buy tea ${pathname.slice(10)}</button>`));
  return PAGES[pathname.replace(/(.)\/$/, '$1')] ? send(200, PAGES[pathname.replace(/(.)\/$/, '$1')]()) : send(404, 'gone');
});
let site;
let browser;
before(async () => {
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  site = `http://127.0.0.1:${server.address().port}`;
  browser = await openBrowser();
});
after(async () => { await browser.close(); server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
const run = (...args) => new Promise((done) => {
  const child = spawn(process.execPath, [path.join(root, 'bin/every-phone.js'), ...args], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
  let [out, err] = ['', ''];
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err += d; });
  child.on('close', (status) => done({ status, out, err }));
});
/** Logs in the way a person does, in a window that can be driven. */
const enter = () => {
  const done = (async () => {
    let p;
    while (!(p = browser.contexts().flatMap((c) => c.pages()).find((q) => q.url().endsWith('/login')))) await new Promise((next) => { setTimeout(next, 100); });
    await p.fill('[name=name]', 'test');
    await p.fill('[name=password]', 'secret-word');
    await p.click('.b');
    await p.waitForURL('**/account');
  })();
  return logIn(`${site}/account`, { browser, done });
};

test('what is typed after the first address', () => {
  assert.deepEqual(toPages(['https://a.test/x', '/gems', 'about', 'https://b.test/', 'c.test/tea', 'page.html', '/gems', 'C:/Program Files/Git/shop/tea']), ['https://a.test/x', 'https://a.test/gems', 'https://a.test/about', 'https://b.test/', 'https://c.test/tea', 'https://a.test/page.html', 'https://a.test/shop/tea']);
  assert.deepEqual([nameOf('http://localhost:3000'), nameOf('https://a.test/gems/?page=2'), pathOf('localhost:3000/gems'), pathOf('index.html')], ['/', '/gems/?page=2', '/gems', 'index.html']);
});

test('links that could change something are not followed', () => {
  const links = (...list) => follow(list.map((l) => (typeof l === 'string' ? { href: l, text: 'x' } : l)), 'https://a.test/shop');
  assert.deepEqual(links('/logout', '/account/sign-out', '/orders/3/delete', '/cart?action=remove&id=3', '/x?do=add-to-cart', { href: '/bye', text: 'Log out' }, { href: '/a', text: '× Delete account' }, { href: '/b', text: 'Abmelden' }, { href: '/c', text: 'x', act: true }), []);
  assert.deepEqual(links('mailto:me@a.test', 'javascript:void 0', 'https://b.test/', 'http://a.test/', '/list.pdf', '/photo.JPG', 'https://['), []);
  // Rather one page too few: a word like "delete" anywhere in the address is enough.
  assert.deepEqual(links('/blog/how-to-delete-a-file'), []);
  const fine = ['/deleted-scenes', '/signature', '/a.html', '/v1.2'];
  assert.deepEqual(links(...fine, { href: '/terms', text: 'Cancellation policy' }), [...fine, '/terms'].map((p) => `https://a.test${p}`));
  assert.equal(tidy('https://a.test/x/?utm_source=a&b=1#top'), 'https://a.test/x?b=1');
  assert.deepEqual([alike(['a', 'b'], ['a', 'b']), alike(['a'], ['b']), alike([], [])], [1, 0, 0]);
});

test('the pages of a site: one of each kind, and nothing that ends the login', async () => {
  asked.length = 0;
  const { pages, like, broken, more } = await findPages(browser, site);
  assert.deepEqual(pages.map(nameOf), ['/', '/products', '/about', '/login', '/products/1']);
  assert.deepEqual([like.length, new Set(like.map((l) => nameOf(l.as))), broken.map((b) => nameOf(b.url)), more], [29, new Set(['/products/1']), ['/gone'], 0]);
  assert.ok(asked.filter((a) => /products\/\d/.test(a)).length <= 5, 'thirty products were opened');
  assert.deepEqual(asked.filter((a) => /logout|\/out|delete|pdf/.test(a)), []);
  assert.equal((await findPages(browser, site, { most: 2 })).pages.length, 2);
  await assert.rejects(findPages(browser, `${site}/nothing`), /404/);
});

test('a login is kept, is used on every page, and goes into no result', async () => {
  const session = await enter();
  const file = path.join(dir, 'login.json');
  assert.equal(writeSession(file, session), null);
  assert.deepEqual(readSession(file), JSON.parse(JSON.stringify(session)));
  assert.ok(!readFileSync(file, 'utf8').includes('secret-word'));
  writeFileSync(path.join(dir, 'other.json'), '{}');
  assert.throws(() => readSession(path.join(dir, 'other.json')), /not a login kept/);
  assert.throws(() => readSession(path.join(dir, 'none.json')), /There is no/);

  const few = { screens: SCREENS.slice(0, 1), picture: false, browser };
  const without = await check(`${site}/account/orders`, few);
  assert.deepEqual([without.landed.url, without.landed.asks], [`${site.slice(7)}/login`, true]);
  const inside = await check(`${site}/account/orders`, { ...few, session });
  assert.deepEqual([inside.landed, inside.problems.map((p) => p.rule)], [undefined, ['sideways-scroll', 'tap-small']]);
  // The page knows the visitor only from its sessionStorage.
  assert.deepEqual((await check(`${site}/account/app`, { ...few, session })).problems.map((p) => p.rule), ['tap-small']);

  asked.length = 0;
  const r = await run(`${site}/account`, '--all-pages', '--session', file, '--screens', '320x568', '--json', '--no-picture');
  assert.equal(r.status, 1, r.err);
  const data = JSON.parse(r.out);
  assert.deepEqual(data.pages.map((p) => p.name).sort(), ['/', '/about', '/account', '/account/app', '/account/orders', '/products', '/products/1']);
  assert.deepEqual(asked.filter((a) => /logout|\/out|delete|POST/.test(a)), []);
  assert.ok(!r.out.includes('name=ok') && !r.out.includes('"cookies"'));
});

test('a login inside a git repository that is not ignored gives a warning', () => {
  const repo = mkdtempSync(path.join(dir, 'repo-'));
  spawnSync('git', ['init', '-q'], { cwd: repo });
  const session = { state: { cookies: [], origins: [] }, storage: {} };
  assert.match(writeSession(path.join(repo, 'login.json'), session), /not ignored/);
  writeFileSync(path.join(repo, '.gitignore'), 'login.json\n');
  assert.equal(writeSession(path.join(repo, 'login.json'), session), null);
});

test('several pages: one result, then what a fix changed', async () => {
  const [picture, report, saved] = ['p.png', 'r.html', 's.json'].map((f) => path.join(dir, f));
  small = true;
  const first = await run(site, '/about', '/products/7', '/nowhere', '--screens', '320x568,667x375', '--out', picture, '--report', report, '--save', saved);
  assert.equal(first.status, 2, first.err); // one page could not be opened
  assert.match(first.out, /! \/ +1 warning\n✗ \/about +1 error, 1 warning\n! \/products\/7 +1 warning\n\? \/nowhere +could not be checked: the page answered 404/);
  assert.match(first.out, /"s" is 30 × 30.*\n +on \/, \/about, \/products\/7, on every screen/);
  assert.match(first.out, /on \/about, on 320x568/);
  assert.match(first.out, /1 error, 1 warning on 4 pages/);
  assert.ok(existsSync(picture));
  const html = readFileSync(report, 'utf8');
  assert.equal(html.match(/<details class="page">/g).length, 4);

  small = false;
  try {
    const second = await run(site, '/about', '--screens', '320x568,667x375', '--no-picture', '--before', saved, '--json');
    assert.equal(second.status, 1, second.err);
    const { comparison, problems } = JSON.parse(second.out);
    assert.deepEqual([comparison.fixed.map((p) => [p.rule, p.pages]), comparison.new, comparison.left.map((p) => p.pages)], [[['tap-small', ['/', '/about']]], [], [['/about']]]);
    assert.deepEqual(problems.map((p) => p.rule), ['sideways-scroll']);
    // One page, with a file that has several.
    assert.match((await run(`${site}/about`, '--screens', '320x568', '--no-picture', '--before', saved)).out, /✓ 1 fixed/);
    assert.match((await run(`${site}/login`, '--screens', '320x568', '--no-picture', '--before', saved)).err, /has no check of \/login/);
  } finally { small = true; }
  // The report itself works on phones.
  const own = await check(new URL(`file:///${report.replace(/\\/g, '/').replace(/^\//, '')}`).href, { picture: false, browser });
  assert.deepEqual(own.problems.map((p) => `${p.rule} ${p.detail} ${p.selector}`), []);
});

test('options that do not go together', async () => {
  for (const [args, message] of [
    [[site, '/about', '--watch'], /--watch checks one page/],
    [[site, '--max-pages', '3'], /goes together with --all-pages/],
    [[site, '--all-pages', '--max-pages', 'many'], /whole number/],
    [[path.join(root, 'test/pages/00-clean.html'), '--login'], /not for a file/],
    [[site, '--session', 'none.json'], /There is no none\.json/],
  ]) {
    const r = await run(...args);
    assert.equal(r.status, 2);
    assert.match(r.err, message);
  }
});

test('the words for GitHub, and the same problem on several pages', () => {
  const p = (selector, screens) => ({ rule: 'tap-small', level: 'warning', title: 'Small', detail: '"a" is 30 × 30', selector, screens, fix: 'Larger' });
  const problems = mergeProblems([{ name: '/', problems: [p('.a', ['1x1'])] }, { name: '/b', problems: [p('.a', ['2x2']), p('.c', ['1x1'])] }]);
  assert.deepEqual(problems.map((q) => [q.selector, q.pages, q.screens]), [['.a', ['/', '/b'], ['1x1', '2x2']], ['.c', ['/b'], ['1x1']]]);
  const screens = [{ name: 'A', width: 1, height: 1 }, { name: 'B', width: 2, height: 2 }];
  const text = words({ name: 'x', url: 'https://a.test', code: 0, data: { problems, pages: [{ name: '/', problems: [], screens }, { name: '/b`', problems: [], screens }] } });
  assert.match(text, /every-phone: 2 of 2 pages without errors/);
  assert.match(text, /on every page, on every screen/);
  assert.match(text, /- ✓ `` \/b` `` `no problems`/);
  assert.equal(onPages(['/a', '/b', '/c'], 9, 2), 'on /a, /b and 1 more page');
});
