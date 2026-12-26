// What is opened, what is never touched, and what is left behind.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import { openBrowser } from '../src/browser.js';
import { check, SCREENS } from '../src/index.js';
import { sayUnopened } from '../src/say.js';

const ask = [];
let server;
let browser;
let html = '';
before(async () => {
  browser = await openBrowser();
  server = createServer((request, response) => { ask.push(`${request.method} ${request.url}`); response.setHeader('content-type', 'text/html').end(html); });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
});
after(async () => { await browser?.close(); server?.close(); server?.closeAllConnections(); });
const run = async (body, screens = SCREENS.slice(0, 1)) => {
  ask.length = 0;
  html = `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shop</title><link rel="icon" href="data:,"><style>*{box-sizing:border-box}body{font:16px sans-serif}button,a,input{min-height:48px;min-width:48px;font-size:16px}a{display:block}</style><body><h1>Shop</h1>${body}<script>const said = (what) => fetch('/said/' + what);</script>`;
  const result = await check(`http://127.0.0.1:${server.address().port}/`, { screens, browser, picture: false });
  assert.deepEqual(result.screens.filter((s) => s.error), []);
  return { said: ask.filter((a) => a.includes('/said/')).map((a) => a.split('/said/')[1]), problems: result.problems, unopened: result.unopened, sent: ask.filter((a) => !a.startsWith('GET')) };
};

test('only buttons that say what they open are tapped, and nothing is sent', async () => {
  const { said, sent, unopened } = await run(`
    <button onclick="said('delete')">Delete</button> <button onclick="said('buy')">Buy now</button> <a href="#x" onclick="said('link')">Read more</a>
    <button aria-haspopup="menu" onclick="said('dropdown');fetch('/order', { method: 'POST' })">Sort</button>
    <button data-bs-toggle="modal" onclick="said('modal');navigator.sendBeacon('/track', 'x')">Sign in</button>
    <button role="tab" aria-selected="true" onclick="said('open-tab')">One</button><button role="tab" aria-selected="false" onclick="said('tab')">Two</button>
    <button aria-haspopup="dialog" disabled onclick="said('disabled')">Not now</button>`);
  assert.deepEqual([[...new Set(said)], sent], [['dropdown', 'tab', 'modal'], []]);
  assert.equal(unopened, undefined);
});

test('the same button on every product is tapped once', async () => {
  const { said } = await run(Array.from({ length: 6 }, (_, i) => `<button aria-haspopup="dialog" onclick="said('look${i}')">Quick look</button>`).join('') + ['Size', 'Colour', 'Gift', 'Help'].map((n) => `<button aria-haspopup="dialog" onclick="said('${n}')">${n}</button>`).join(''));
  assert.deepEqual(said, ['look0', 'Size', 'Colour']);
});

test('a dialog that ignores Escape is closed with its own button, and the next one is still checked', async () => {
  const dialog = (id, css) => `<button aria-haspopup="dialog" onclick="document.getElementById('${id}').hidden=false">Open ${id}</button><div id="${id}" role="dialog" aria-label="${id}" hidden style="position:fixed;inset:0;background:#fff"><button aria-label="Close ${id}" onclick="this.parentElement.hidden=true">×</button><input aria-label="Field ${id}" style="${css}"></div>`;
  const { problems } = await run(`<style>[hidden]{display:none}</style>${dialog('a', '')}${dialog('b', 'font-size:12px')}`);
  assert.deepEqual(problems.map((p) => [p.rule, p.menu, p.kind]), [['input-zoom', 'Open b', 'dialog']]);
});

test('what did not open is said, and what is not there is not', async () => {
  const menu = (name, css = '') => `<button aria-expanded="false" style="${css}" onclick="this.setAttribute('aria-expanded',true)">${name}</button>`;
  const bar = '<div style="position:fixed;inset:0 0 auto;height:120px;background:#fff">Sale</div>';
  const covered = await run(`${menu('Teas', 'position:fixed;top:10px;left:10px')}${menu('Cups', 'position:fixed;top:200px;left:10px')}${menu('Hidden', 'display:none')}${bar}`);
  assert.deepEqual(covered.unopened.map((u) => [u.kind, u.name]), [['menu', 'Teas']]);
  // A dialog that never closes stands in front of the next one.
  const stuck = (id) => `<button aria-haspopup="dialog" onclick="document.getElementById('${id}').hidden=false">Open ${id}</button><div id="${id}" role="dialog" aria-label="${id}" hidden style="position:fixed;inset:0;background:#fff"><p>Stay</p></div>`;
  assert.deepEqual((await run(`<style>[hidden]{display:none}</style>${stuck('a')}${stuck('b')}`)).unopened.map((u) => [u.kind, u.name]), [['dialog', 'Open b']]);
  // A menu that takes its own button away has done its work.
  assert.equal((await run('<button aria-expanded="false" onclick="this.remove()">More</button><button aria-expanded="false">Sort</button>')).unopened, undefined);
  assert.equal(sayUnopened({ kind: 'menu', name: 'Teas', screens: ['1x1'], pages: ['/', '/a'] }, 1, 2), 'The menu "Teas" did not open (on every page, on every screen), so what is in it was not checked');
  assert.equal(sayUnopened({ kind: 'tab', name: 'tab', screens: ['1x1'] }, 2), 'A tab did not open (on 1x1), so what is in it was not checked');
});

test('what only shows because the page was scrolled does not belong to the menu', async () => {
  const { problems } = await run('<div style="height:2000px"></div><button aria-expanded="false" onclick="this.setAttribute(\'aria-expanded\',true)">Sort</button><input readonly value="link" aria-label="Link" style="font-size:12px"><button id="up" hidden style="position:fixed;right:0;bottom:90px;min-height:30px;height:30px">Back to top</button><style>[hidden]{display:none}</style><script>addEventListener("scroll",()=>{document.querySelector("#up").hidden=scrollY<100})</script>');
  assert.deepEqual(problems.filter((p) => p.menu || p.rule === 'input-zoom'), []);
});

test('a dialog that is wider than the screen hangs over both edges', async () => {
  const { problems } = await run('<style>dialog:modal{width:520px;max-width:none;left:50%;right:auto;margin:0;transform:translateX(-50%);overflow:visible}</style><button aria-haspopup="dialog" onclick="document.querySelector(\'dialog\').showModal()">Offers</button><dialog aria-label="Offers"><div style="display:flex;justify-content:space-between"><button>Back</button><button autofocus>Middle</button><button>Next</button></div></dialog>');
  assert.deepEqual([...new Set(problems.map((p) => p.rule))], ['cut-off']);
  assert.deepEqual(problems.map((p) => p.detail).sort(), ['"Back" is past the left edge', '"Next"']);
});
