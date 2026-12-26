import { ENGINES, openBrowser } from './browser.js';
import { compareRuns } from './compare.js';
import { drawComparison } from './comparison.js';
import { group, groupUnopened } from './group.js';
import { inspect, inspectHomeBar, mark } from './inspect.js';
import { drawPicture } from './picture.js';
import { drawReport } from './report.js';
import { RULES } from './rules.js';
import { addCode, OPENS, openAll, sortFindings } from './open.js';
import { isWebkit, openPhone, photograph } from './phone.js';
import { DEVICES, SCREENS, TABLETS } from './screens.js';
import { pack, unpack } from './saved.js';
import { title } from './text.js';
import { findWidths, WIDTHS } from './widths.js';

const AT_ONCE = 4;

/**
 * Checks one page on every screen. Returns the findings, grouped, and one picture (PNG).
 * `engine` is "chrome" or "webkit". A `browser` that is already open is used as it is.
 * With `before` (the `run` of an earlier check, or what unpack() returns) it also says what changed, and the picture shows both.
 */
export async function check(url, { screens = SCREENS, menus = true, widths = false, report = false, picture = true, before = null, timeout = 30000, engine = 'chrome', session, onScreen = () => {}, browser: shared } = {}) {
  const browser = shared ?? await openBrowser(engine);
  const used = isWebkit(browser) ? 'webkit' : 'chrome';
  try {
    const results = new Array(screens.length);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, screens.length) }, async () => {
      while (next < screens.length) {
        const i = next++;
        results[i] = await checkScreen(browser, url, screens[i], { menus, timeout, session });
        onScreen(results[i]);
      }
    }));
    const problems = group(results);
    // With no viewport tag a phone does not follow the width, so there is nothing to find.
    const breaks = widths && results.some((r) => !r.error) && !problems.some((p) => p.rule === 'no-viewport') ? await findWidths(browser, url, { timeout, session }) : null;
    const run = { url, engine: used, page: title(url), date: new Date(), menus, opens: OPENS, results, breaks };
    const comparison = before && compareRuns(before, run);
    const drawn = picture ? await draw(browser, (artist) => (comparison ? drawComparison(artist, { url, comparison, engine: ENGINES[used] }) : drawPicture(artist, { url, results, problems, breaks, engine: ENGINES[used] }))) : null;
    const landed = sameEnd(results);
    const unopened = groupUnopened(results);
    return { url, engine: used, ...(landed && { landed }), ...(unopened.length && { unopened }), screens: results.map(({ shot, landed: _, unopened: __, ...rest }) => rest), problems, ...(widths && { widths: breaks }), ...(comparison && { comparison }), picture: drawn, run, ...(report && { report: drawReport({ url, results, problems, breaks, comparison, unopened, engine: ENGINES[used] }) }) };
  } finally {
    if (!shared) await browser.close();
  }
}

/** The sheet is drawn in Chrome when it is there, because small text in WebKit's pictures is rough on Windows. */
export async function draw(browser, sheet) {
  const artist = isWebkit(browser) ? await openBrowser().catch(() => null) : null;
  try { return await sheet(artist ?? browser); } finally { await artist?.close(); }
}

async function checkScreen(browser, url, screen, { menus, timeout, session }) {
  const { width: W, height: H } = screen;
  const result = { ...screen, findings: [], error: null, shot: null };
  let context;
  try {
    let page;
    ({ context, page } = await openPhone(browser, url, screen, timeout, session));
    result.landed = await elsewhere(page, url);
    const findings = await page.evaluate(inspect, { W, H, phase: 'page' });
    findings.push(...await homeBar(context, page, screen));
    result.findings = findings;

    const worst = sortFindings(findings)[0];
    if (worst) await page.evaluate(mark, { ref: worst.ref, W, H, level: RULES[worst.rule].level });
    result.shot = await photograph(page, { type: 'jpeg', quality: 80 });
    await page.evaluate(() => document.getElementById('__every-phone-mark')?.remove());

    // After the picture, because trying things on the page could change it.
    await addCode(page, screen, findings.filter((f) => f.rule !== 'home-bar'), { phase: 'page' });

    if (menus) await openAll(page, screen, result, worst);
  } catch (error) {
    result.error = explain(String(error?.message ?? error).split('\n')[0]);
  } finally {
    await context?.close();
  }
  return result;
}

/** Where the site sent the visitor instead, and whether that page asks for a password: { url, asks }. */
async function elsewhere(page, asked) {
  const [from, to] = [asked, page.url()].map((u) => { const url = new URL(u); return url.origin.replace(/^https?:\/\/(?:www\.)?/, '') + url.pathname.replace(/\/+$/, ''); });
  if (from === to) return null;
  return { url: page.url(), asks: await page.evaluate(() => !!document.querySelector('input[type=password]')).catch(() => false) };
}

/** The same other page on every screen, or nothing. */
function sameEnd(results) {
  const ends = results.filter((r) => !r.error).map((r) => r.landed);
  return ends.length && ends.every((e) => e && e.url === ends[0].url) ? { url: title(ends[0].url), asks: ends[0].asks } : null;
}

/** Says the usual loading failures in plain words. */
function explain(message) {
  if (/ERR_NAME_NOT_RESOLVED/.test(message)) return 'there is no website at this address. Check the spelling.';
  if (/ERR_CONNECTION_REFUSED/.test(message)) return 'nothing answers at this address. If it is your own project, start it first.';
  if (/ERR_INTERNET_DISCONNECTED/.test(message)) return 'this computer is not connected to the internet.';
  if (/Timeout .* exceeded/.test(message)) return 'the page took too long to load.';
  return message.replace(/file:\/\/\S*\//g, ''); // no folder names in something people share
}

async function homeBar(context, page, { width: W, height: H, tablet }) {
  const upright = H > W;
  const bar = tablet ? 20 : upright ? 34 : 21;
  let session;
  try {
    session = await context.newCDPSession(page);
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: upright ? 59 : 0, bottom: bar, left: upright ? 0 : 59, right: upright ? 0 : 59 } });
    await page.waitForTimeout(80);
    return await addCode(page, { width: W, height: H }, await page.evaluate(inspectHomeBar, { H, bar }), { phase: 'page', bar });
  } catch {
    return []; // an older browser that cannot pretend to have a notch
  } finally {
    await session?.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } }).catch(() => {});
    await session?.detach().catch(() => {});
  }
}

export { findPages } from './discover.js';
export { logIn } from './login.js';
export { checkPages } from './pages.js';
export { DEVICES, pack, unpack, RULES, SCREENS, TABLETS, WIDTHS };
