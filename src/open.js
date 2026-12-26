import { inspect, mark } from './inspect.js';
import { photograph, tap } from './phone.js';
import { RULES } from './rules.js';
import { suggest } from './suggest.js';

const RANK = Object.keys(RULES);
export const sortFindings = (list) => [...list].sort((a, b) => RANK.indexOf(a.rule) - RANK.indexOf(b.rule));

/** Gives each finding the CSS that put it right when it was tried on the page, if there is any: finding.code = { selector, css }. */
export async function addCode(page, { width: W, height: H }, findings, { phase, bar }) {
  const items = findings.map(({ rule, ref, hint }, i) => ({ i, rule, ref, hint }));
  // A check without a suggestion is still a good check.
  for (const { i, late, ...code } of items.length ? await page.evaluate(suggest, { W, H, items, phase, bar }).catch(() => []) : []) findings[i][late ? 'late' : 'code'] = late ?? code;
  for (const finding of findings) delete finding.hint;
  return findings;
}

// Only buttons that say themselves what they open are tapped. Any other button could be "Delete" or "Buy".
// Dialogs come last, because one that does not close again stands in front of everything else.
const KINDS = {
  menu: { most: 4, find: ['button[aria-expanded=false]', '[role=button][aria-expanded=false]', 'details:not([open]) > summary', 'button:not([aria-expanded]):is([aria-label*="menu" i], [class*="menu" i], [class*="hamburger" i], [id*="menu" i])', ':is(button, [role=button])[aria-haspopup]:not([aria-haspopup=false])', '[data-bs-toggle=dropdown]', 'button[popovertarget]'] },
  tab: { most: 3, find: ['[role=tab][aria-selected=false]:not([aria-disabled=true])'] },
  dialog: { most: 3, find: [':is(a, button, [role=button])[aria-haspopup=dialog]', '[data-bs-toggle=modal]', '[data-bs-toggle=offcanvas]', '[data-toggle=modal]', 'button[command=show-modal]', 'button[onclick*="showModal"]'] },
};
export const OPENS = Object.keys(KINDS);

/** Marks what can be opened on this screen: [{ kind, name }], and the same list of elements in the page. */
function openers(kinds) {
  const list = [];
  const taken = new Set();
  const targetIsDialog = (el) => {
    const id = el.getAttribute('aria-controls') || el.getAttribute('commandfor') || el.getAttribute('popovertarget');
    return !!id && !!document.getElementById(id)?.matches('dialog,[role=dialog],[role=alertdialog]');
  };
  const find = Object.fromEntries(Object.entries(kinds).map(([kind, { find: selectors }]) => [kind, [...document.querySelectorAll(selectors.join())]]));
  const dialogs = new Set([...find.dialog, ...find.menu.filter(targetIsDialog)]);
  const all = { menu: find.menu.filter((el) => !dialogs.has(el)), tab: find.tab, dialog: [...dialogs] };
  for (const [kind, { most }] of Object.entries(kinds)) {
    const names = new Set();
    for (const el of all[kind]) {
      if (names.size >= most) break;
      const r = el.getBoundingClientRect();
      if (taken.has(el) || r.width <= 1 || r.height <= 1 || el.disabled || !(el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true)) continue;
      const said = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30);
      // Twenty products with a "Quick look" button open the same dialog twenty times. One is enough.
      const key = said || `#${names.size}`;
      if (names.has(key)) continue;
      names.add(key);
      taken.add(el);
      list.push({ kind, name: said || kind, el });
    }
  }
  window.__everyPhoneOpeners = list.map(({ el }) => el);
  return list.map(({ kind, name }) => ({ kind, name }));
}

/** Opens menus, tabs and dialogs, and looks for what is wrong in them. Nothing is sent to the site while they are being tapped. */
export async function openAll(page, { width: W, height: H }, result, worstBefore) {
  await page.route('**/*', (route) => (/^(GET|HEAD|OPTIONS)$/.test(route.request().method()) && !route.request().isNavigationRequest() ? route.fallback() : route.abort()));
  const known = new Set(result.findings.map((f) => f.rule + f.detail));
  const list = await page.evaluate(openers, KINDS);
  let worst = worstBefore;
  result.unopened = [];
  for (const [i, { kind, name }] of list.entries()) {
    let handle;
    try {
      handle = (await page.evaluateHandle((n) => window.__everyPhoneOpeners[n], i)).asElement();
      // Going to the button can bring something itself, such as "Back to top". That does not belong to what opens.
      await handle.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(100);
      await page.evaluate(inspect, { W, H, phase: 'before' });
      await tap(handle);
      await page.waitForTimeout(350);
      const fresh = (await page.evaluate(inspect, { W, H, phase: 'menu' })).filter((f) => !known.has(f.rule + f.detail));
      // The page was already too wide: a different width is not a new problem.
      const extra = fresh.filter((f) => !(f.rule === 'sideways-scroll' && result.findings.some((g) => g.rule === f.rule)));
      for (const finding of extra) { known.add(finding.rule + finding.detail); finding.menu = name; finding.kind = kind; result.findings.push(finding); }
      const top = sortFindings(extra)[0];
      if (top && (!worst || RANK.indexOf(top.rule) < RANK.indexOf(worst.rule))) {
        worst = top;
        await page.evaluate(mark, { ref: top.ref, W, H, level: RULES[top.rule].level });
        result.shot = await photograph(page, { type: 'jpeg', quality: 80 });
        await page.evaluate(() => document.getElementById('__every-phone-mark')?.remove());
      }
      await addCode(page, { width: W, height: H }, extra, { phase: 'menu' });
      if (kind === 'menu') await tap(handle, 800).catch(() => page.keyboard.press('Escape'));
      if (kind === 'dialog' && !await closeDialog(page)) { result.unopened.push(...list.slice(i + 1)); break; } // it stands in front of the others
      await page.waitForTimeout(150);
    } catch {
      // The next one may still work. A button that went away is no loss, but one that shows and does not open is something nobody looked at.
      if (await handle?.isVisible().catch(() => false)) result.unopened.push({ kind, name });
    }
  }
}

/** Closes a dialog the way a visitor would: the Escape key, or its own close button. */
async function closeDialog(page) {
  const open = () => page.evaluate(() => [...document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')].some((d) => {
    const r = d.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth && (d.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true);
  }));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  if (!await open()) return true;
  await page.evaluate(() => document.querySelector(':is(dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]) :is([data-bs-dismiss],[data-dismiss],[aria-label*="close" i],[class*="close" i])')?.click());
  await page.waitForTimeout(350);
  return !await open();
}
