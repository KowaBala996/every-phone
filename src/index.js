import { openBrowser } from './browser.js';
import { inspect, inspectHomeBar, mark } from './inspect.js';
import { drawPicture } from './picture.js';
import { drawReport } from './report.js';
import { RULES } from './rules.js';
import { openPhone, photograph } from './phone.js';
import { SCREENS, TABLETS } from './screens.js';
import { findWidths, WIDTHS } from './widths.js';

const AT_ONCE = 4;
const MENUS = 4;
const RANK = Object.keys(RULES);

/** Checks one page on every screen. Returns the findings, grouped, and one picture (PNG). */
export async function check(url, { screens = SCREENS, menus = true, widths = false, report = false, timeout = 30000, onScreen = () => {}, browser: shared } = {}) {
  const browser = shared ?? await openBrowser();
  try {
    const results = new Array(screens.length);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, screens.length) }, async () => {
      while (next < screens.length) {
        const i = next++;
        results[i] = await checkScreen(browser, url, screens[i], { menus, timeout });
        onScreen(results[i]);
      }
    }));
    const problems = group(results);
    // With no viewport tag a phone does not follow the width, so there is nothing to find.
    const breaks = widths && results.some((r) => !r.error) && !problems.some((p) => p.rule === 'no-viewport') ? await findWidths(browser, url, { timeout }) : null;
    const picture = await drawPicture(browser, { url, results, problems, breaks });
    return { url, screens: results.map(({ shot, ...rest }) => rest), problems, ...(widths && { widths: breaks }), picture, ...(report && { report: drawReport({ url, results, problems, breaks }) }) };
  } finally {
    if (!shared) await browser.close();
  }
}

async function checkScreen(browser, url, screen, { menus, timeout }) {
  const { width: W, height: H } = screen;
  const result = { ...screen, findings: [], error: null, shot: null };
  let context;
  try {
    let page;
    ({ context, page } = await openPhone(browser, url, screen, timeout));
    const findings = await page.evaluate(inspect, { W, H, phase: 'page' });
    findings.push(...await homeBar(context, page, screen));
    result.findings = findings;

    const worst = sortFindings(findings)[0];
    if (worst) await page.evaluate(mark, { ref: worst.ref, W, H, level: RULES[worst.rule].level });
    result.shot = await photograph(page, { type: 'jpeg', quality: 80 });
    await page.evaluate(() => document.getElementById('__every-phone-mark')?.remove());

    if (menus) await openMenus(context, page, screen, result, worst);
  } catch (error) {
    result.error = explain(String(error?.message ?? error).split('\n')[0]);
  } finally {
    await context?.close();
  }
  return result;
}

/** Says the usual loading failures in plain words. */
function explain(message) {
  if (/ERR_NAME_NOT_RESOLVED/.test(message)) return 'there is no website at this address. Check the spelling.';
  if (/ERR_CONNECTION_REFUSED/.test(message)) return 'nothing answers at this address. If it is your own project, start it first.';
  if (/ERR_INTERNET_DISCONNECTED/.test(message)) return 'this computer is not connected to the internet.';
  if (/Timeout .* exceeded/.test(message)) return 'the page took too long to load.';
  return message;
}

async function homeBar(context, page, { width: W, height: H, tablet }) {
  const upright = H > W;
  const bar = tablet ? 20 : upright ? 34 : 21;
  let session;
  try {
    session = await context.newCDPSession(page);
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: upright ? 59 : 0, bottom: bar, left: upright ? 0 : 59, right: upright ? 0 : 59 } });
    await page.waitForTimeout(80);
    return await page.evaluate(inspectHomeBar, { H, bar });
  } catch {
    return []; // an older browser that cannot pretend to have a notch
  } finally {
    await session?.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } }).catch(() => {});
    await session?.detach().catch(() => {});
  }
}

/** Opens each menu and looks for what it breaks. Nothing is sent to the site while menus are being tapped. */
async function openMenus(context, page, { width: W, height: H }, result, worstBefore) {
  await page.route('**/*', (route) => (/^(GET|HEAD|OPTIONS)$/.test(route.request().method()) && !route.request().isNavigationRequest() ? route.fallback() : route.abort()));
  const known = new Set(result.findings.map((f) => f.rule + f.detail));
  const buttons = page.locator('button[aria-expanded=false]:visible, [role=button][aria-expanded=false]:visible, details:not([open]) > summary:visible, button:visible:not([aria-expanded]):is([aria-label*="menu" i], [class*="menu" i], [class*="hamburger" i], [id*="menu" i])');
  const handles = (await buttons.elementHandles()).slice(0, MENUS);
  let worst = worstBefore;
  for (const handle of handles) {
    try {
      const name = await handle.evaluate((el) => (el.innerText || el.getAttribute('aria-label') || 'menu').trim().replace(/\s+/g, ' ').slice(0, 30));
      await page.evaluate(inspect, { W, H, phase: 'before' });
      await handle.click({ timeout: 1500 });
      await page.waitForTimeout(350);
      const fresh = (await page.evaluate(inspect, { W, H, phase: 'menu' })).filter((f) => !known.has(f.rule + f.detail));
      // The page was already too wide: a different width is not a new problem.
      const extra = fresh.filter((f) => !(f.rule === 'sideways-scroll' && result.findings.some((g) => g.rule === f.rule)));
      for (const finding of extra) { known.add(finding.rule + finding.detail); finding.menu = name; result.findings.push(finding); }
      const top = sortFindings(extra)[0];
      if (top && (!worst || RANK.indexOf(top.rule) < RANK.indexOf(worst.rule))) {
        worst = top;
        await page.evaluate(mark, { ref: top.ref, W, H, level: RULES[top.rule].level });
        result.shot = await photograph(page, { type: 'jpeg', quality: 80 });
        await page.evaluate(() => document.getElementById('__every-phone-mark')?.remove());
      }
      await handle.click({ timeout: 800 }).catch(() => page.keyboard.press('Escape'));
      await page.waitForTimeout(150);
    } catch { /* the button went away or is covered; the next one may still work */ }
  }
}

const sortFindings = (list) => [...list].sort((a, b) => RANK.indexOf(a.rule) - RANK.indexOf(b.rule));

/** Puts the same finding on several screens into one line. Sizes differ per screen, so numbers are ignored. */
function group(results) {
  const groups = new Map();
  for (const screen of results) {
    for (const finding of screen.findings) {
      const same = `${finding.rule}|${finding.selector}|${finding.menu ?? ''}|${finding.detail.replace(/[\d.]+/g, '#')}`;
      const entry = groups.get(same) ?? { rule: finding.rule, ...RULES[finding.rule], detail: finding.detail, selector: finding.selector, menu: finding.menu, screens: [] };
      const size = `${screen.width}x${screen.height}`;
      if (!entry.screens.includes(size)) entry.screens.push(size);
      groups.set(same, entry);
    }
  }
  return [...groups.values()].sort((a, b) => RANK.indexOf(a.rule) - RANK.indexOf(b.rule) || b.screens.length - a.screens.length);
}

export { RULES, SCREENS, TABLETS, WIDTHS };
