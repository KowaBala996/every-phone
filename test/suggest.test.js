// Every suggested rule must really put its problem right: it is pasted at the end of the page's CSS, and the page is checked again.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { words } from '../action/words.js';
import { openBrowser } from '../src/browser.js';
import { cssFor } from '../src/group.js';
import { check, SCREENS } from '../src/index.js';
import { inspect } from '../src/inspect.js';
import { openPhone } from '../src/phone.js';
import { suggest } from '../src/suggest.js';

// The narrowest screen and a flat one, one test at a time: on a slow computer more at once makes a menu open too late.
const FEW = SCREENS.filter((s) => ['320x568', '667x375'].includes(`${s.width}x${s.height}`));
const page = (css, body, fit = '') => `data:text/html,${encodeURIComponent(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tea</title><meta name="viewport" content="width=device-width${fit}"><style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 sans-serif;color:#111;background:#fff}main{padding:16px}${css}</style></head><body>${body}</body></html>`)}`;
const LINES = '<p>Our tea is picked by hand and dried slowly.</p>'.repeat(30);
const MENU = '<button class="btn" aria-expanded="false" onclick="m.hidden=!m.hidden;this.setAttribute(\'aria-expanded\',!m.hidden)">Menu</button>';
const BTN = '.btn{min-width:48px;min-height:48px;font-size:16px}[hidden]{display:none!important}';

const FIXED = {
  'a field with small text': ['input-zoom', '.f{font-size:14px;height:48px}', '<main><input class="f" aria-label="Town"></main>', 'font-size: 16px;'],
  'small print': ['small-text', '.s{font-size:10px}', '<main><p class="s">Picked this morning</p></main>', 'font-size: 12px;'],
  'faint text': ['low-contrast', '.s{color:#999}', '<main><p class="s">Picked this morning</p></main>', 'color: #767676;'],
  'faint text on a dark page': ['low-contrast', '.d{background:#123}.s{color:#567}', '<main class="d"><p class="s">Picked this morning</p></main>', /^color: #[0-9a-f]{6};$/],
  'a small button': ['tap-small', '.b{width:32px;height:32px;padding:0}', '<main><button class="b">x</button></main>', 'min-width: 44px; min-height: 44px;'],
  'a small link in a list': ['tap-small', 'li{list-style:none;margin:0 0 30px}', '<main><ul><li><a class="l" href="#a">All our teas</a></li><li><a class="l" href="#b">All our cups</a></li></ul></main>', /^display: inline-block; padding-block: \d+px;$/],
  'posts whose id is a number, and a link of one letter': ['tap-tiny', '.p{margin:0 0 40px}.l{font-size:12px;line-height:14px}', '<main><div id="post_1" class="p"><a class="l" href="#a">x</a></div><div id="post_2" class="p"><a class="l" href="#b">x</a></div></main>', /^display: inline-block; padding-block: \d+px; min-width: 44px; text-align: center;$/],
  'a box that is too wide': ['sideways-scroll', '.w{width:700px;background:#eee}', '<main><div class="w">Tea</div></main>', 'max-width: 100%;'],
  'a wide picture': ['sideways-scroll', '', '<main><img class="w" alt="Tea" width="900" height="300" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E"></main>', 'max-width: 100%; height: auto;'],
  'cards in a row that does not wrap': ['sideways-scroll', '.r{display:flex}.c{width:260px;flex:none}', '<main><div class="r"><div class="c">Green</div><div class="c">Black</div><div class="c">White</div></div></main>', 'flex-wrap: wrap;'],
  'a grid of fixed columns': ['sideways-scroll', '.g{display:grid;grid-template-columns:repeat(3,260px)}', '<main><div class="g"><div>Green</div><div>Black</div><div>White</div></div></main>', 'grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));'],
  'a wide table in its own box': ['sideways-scroll', 'td{min-width:300px}', '<main><div class="t"><table><tr><td>Green</td><td>Black</td><td>White</td></tr></table></div></main>', 'overflow-x: auto;'],
  'a menu taller than the screen': ['unreachable', `${BTN}.m{position:fixed;top:60px;left:0;width:240px;background:#fff}.m a{display:block;height:48px}`, `<main>${MENU}</main><nav class="m" id="m" hidden>${Array.from({ length: 20 }, (_, i) => `<a href="#${i}">Tea ${i}</a>`).join('')}</nav>`, 'max-height: calc(100dvh - 60px); overflow-y: auto;'],
  'a button under a cookie bar': ['covered', `${BTN}.c{position:fixed;left:0;right:0;bottom:0;height:80px;background:#fff}`, `<main>${LINES}<button class="btn">Pay now</button></main><div class="c">We use cookies</div>`, 'padding-bottom: 80px;'],
  'a bar under the home bar': ['home-bar', `${BTN}.c{position:fixed;left:0;right:0;bottom:0;background:#fff}`, `<main>${LINES}</main><div class="c"><button class="btn">Pay now</button></div>`, 'padding-bottom: env(safe-area-inset-bottom);', ',viewport-fit=cover'],
  'a round button at the home bar': ['home-bar', `${BTN}.c{position:fixed;right:8px;bottom:8px}`, `<main>${LINES}</main><button class="btn c">Help</button>`, 'bottom: calc(8px + env(safe-area-inset-bottom));', ',viewport-fit=cover'],
  'a button cut off by a page that hides it': ['cut-off', `${BTN}html,body{overflow-x:hidden}.w{width:760px;display:flex;justify-content:flex-end}`, '<main><div class="w"><button class="btn">Buy now</button></div></main>', 'max-width: 100%;'],
};

// Here the right answer is not a rule for this one element, so only the general advice is given.
const SILENT = {
  'a search panel squeezed by its small parent': ['sideways-scroll', `${BTN}.h{display:flex;justify-content:flex-end}.p{position:relative;width:44px;height:44px;margin-right:90px}.f{position:absolute;left:16px;right:16px;display:flex;padding:12px;border:1px solid}.f input{width:100%;font-size:16px;height:45px}.f button{flex:none;width:150px}`, '<main class="h"><div class="p"><form class="f"><input aria-label="Search"><button class="btn">Search</button></form></div></main>'],
  'a style in the tag itself, which wins over a rule': ['input-zoom', '', '<main><input style="font-size:14px;height:48px" aria-label="Town"></main>'],
  'white words on an orange button': ['low-contrast', `${BTN}.o{background:#f59e0b;color:#fff;border:0}`, '<main><button class="btn o">Buy now</button></main>'],
  'a tick box': ['tap-tiny', '', '<main><input type="checkbox" aria-label="Agree"></main>'],
};

describe('suggested CSS', { concurrency: 1 }, () => {
  let browser;
  before(async () => { browser = await openBrowser(); });
  after(() => browser.close());
  const run = async (...args) => (await check(page(...args), { screens: FEW, picture: false, browser })).problems;

  for (const [name, [rule, css, body, want, fit]] of Object.entries(FIXED)) {
    test(name, async () => {
      const found = (await run(css, body, fit)).filter((p) => p.rule === rule);
      assert.ok(found.length, 'the problem was not found');
      for (const p of found) {
        assert.ok(p.code, `no code for ${p.selector}`);
        assert.match(p.code.css, want instanceof RegExp ? want : new RegExp(`^${want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
        assert.deepEqual(p.code.screens, p.screens);
      }
      if (name.startsWith('posts')) assert.equal(found[0].code.selector, 'body > main > div.p > a.l');
      const again = await run(`${css}\n${cssFor(found, 99, 99)}`, body, fit);
      assert.deepEqual(again.map((p) => `${p.rule} ${p.detail}`), []);
    });
  }
  for (const [name, [rule, css, body]] of Object.entries(SILENT)) {
    test(`no code: ${name}`, async () => {
      const found = (await run(css, body)).filter((p) => p.rule === rule);
      assert.ok(found.length, 'the problem was not found');
      assert.deepEqual(found.map((p) => p.code), found.map(() => undefined));
    });
  }

  test('the page is left as it was', async () => {
    const { context, page: phone } = await openPhone(browser, page('.s{color:#999;font-size:10px;transition:all 5s}.w{width:700px;transition:all 5s}', `<main><p class="s">Picked this morning</p><div class="w">Tea</div>${LINES}</main>`), { width: 390, height: 844 }, 30000);
    const look = () => phone.evaluate(() => [document.documentElement.outerHTML, document.adoptedStyleSheets.length, window.scrollY, document.getAnimations().length, ...[...document.querySelectorAll('.s,.w')].map((el) => `${getComputedStyle(el).color} ${getComputedStyle(el).fontSize} ${el.offsetWidth}`)]);
    const old = await look();
    const found = await phone.evaluate(inspect, { W: 390, H: 844, phase: 'page' });
    const codes = await phone.evaluate(suggest, { W: 390, H: 844, phase: 'page', items: found.map(({ rule, ref, hint }, i) => ({ i, rule, ref, hint })) });
    assert.equal(codes.length, 3);
    assert.deepEqual(await look(), old);
    await context.close();
  });
});

test('the same CSS is written once, and says when it did not work everywhere', () => {
  const p = (selector, screens, not) => ({ screens, code: { selector, css: 'min-width: 44px; min-height: 44px;', screens, not } });
  assert.equal(cssFor([p('.a', ['1x1', '2x2']), p('.b', ['1x1']), { screens: ['1x1'] }]), '.a,\n.b {\n  min-width: 44px;\n  min-height: 44px;\n}');
  assert.match(cssFor([p('.a', ['1x1', '2x2'], ['1x1'])]), /^\.a \{ \/\* not on 1x1 \*\/\n/);
  assert.match(cssFor(['.a', '.b', '.c', '.d', '.e'].map((s) => p(s, ['1x1']))), /^\.a,\n\.b,\n\.c,\n\.d \/\* and 1 more: --json has them all \*\/ \{\n/);
  assert.equal(cssFor([{ screens: ['1x1'] }]), '');
});

test('a class name cannot end the block of code on GitHub', () => {
  const problem = { rule: 'small-text', level: 'warning', title: 'Small', fix: 'Larger', detail: 'x', selector: '.a', screens: ['1x1'], code: { selector: '.\\`\\`\\`` ````', css: 'font-size: 12px;', screens: ['1x1'] } };
  const text = words({ name: 'x', url: 'https://example.com', code: 0, data: { problems: [problem], screens: [{ width: 1, height: 1 }] } });
  assert.match(text, /\n`````css\n[\s\S]*\n`````\n/);
});
