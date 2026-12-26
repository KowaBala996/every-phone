import { toUrl } from './address.js';
import { byRank, sameNumbers } from './group.js';
import { check, draw } from './index.js';
import { ENGINES } from './browser.js';
import { drawPages } from './picture.js';
import { drawReport } from './report.js';
import { title } from './text.js';

/** The part of an address that says which page of the site it is, from what title() makes: "localhost:3000/gems" is "/gems". */
export const pathOf = (page) => (/^[^/?#]*\.html?$/i.test(page) ? page : page.replace(/^[^/?#]*/, '').replace(/^(?!\/)/, '/'));
export const nameOf = (url) => pathOf(title(url));

/** What someone types after the first address: other pages of that site, or other addresses. */
export function toPages([first, ...others]) {
  const start = toUrl(first);
  if (start.startsWith('file:')) return [...new Set([start, ...others.map(toUrl)])];
  const list = others.map((text) => {
    // Git Bash turns /gems into C:/Program Files/Git/gems before we see it.
    const own = text.replace(/^[a-z]:[\\/](?:.*[\\/])?(?:git|msys64|msys2|cygwin64)[\\/]/i, '/');
    if (/^https?:\/\//i.test(own)) return own;
    if (/^(?:localhost|[\w-]+(?:\.[\w-]+)+)(?::\d+)?(?:\/|$)/i.test(own) && !/^[^/]*\.(?:html?|php|aspx?|jsp)$/i.test(own)) return toUrl(own);
    return new URL(own.startsWith('/') ? own : `/${own}`, start).href;
  });
  return [...new Set([start, ...list])];
}

/** Checks pages one after the other, each on every screen. One that cannot be opened does not stop the others. */
export async function checkPages(urls, { before = () => null, onPage = () => {}, ...options } = {}) {
  const pages = [];
  for (const url of urls) {
    const page = { url, name: urls.every((u) => new URL(u).host === new URL(urls[0]).host) ? nameOf(url) : title(url) };
    try {
      const old = await before(url);
      Object.assign(page, await check(url, { ...options, before: old, picture: false, report: false }));
    } catch (error) { Object.assign(page, { problems: [], screens: [], error: error.message }); }
    if (page.screens.length && page.screens.every((s) => s.error)) page.error = page.screens[0].error;
    pages.push(page);
    onPage(page);
  }
  return pages;
}

const same = (p) => `${p.rule}|${p.menu ?? ''}|${sameNumbers(p.detail)}|${p.selector}`;

/** The same problem on several pages, for example in the header, is one problem: { ...problem, pages, screens }. */
export function mergeProblems(lists) {
  const all = new Map();
  for (const { name, problems } of lists) {
    for (const p of problems) {
      const entry = all.get(same(p)) ?? { ...p, screens: [], pages: [] };
      entry.screens = [...new Set([...entry.screens, ...p.screens])];
      entry.pages.push(name);
      // The CSS that worked on the most screens.
      if (p.code && p.code.screens.length > (entry.code?.screens.length ?? 0)) entry.code = p.code;
      all.set(same(p), entry);
    }
  }
  return [...all.values()].sort((a, b) => byRank(a, b) || b.pages.length - a.pages.length || b.screens.length - a.screens.length);
}

/** The menu in the header that does not open is one line, not one for each page. */
function mergeUnopened(pages) {
  const all = new Map();
  for (const p of pages) {
    for (const { kind, name, screens } of p.unopened ?? []) {
      const entry = all.get(kind + name) ?? { kind, name, screens: [], pages: [] };
      entry.screens = [...new Set([...entry.screens, ...screens])];
      entry.pages.push(p.name);
      all.set(kind + name, entry);
    }
  }
  return [...all.values()];
}

/** What changed on all pages together. Only pages that were checked both times count. */
export function mergeComparisons(pages) {
  const both = pages.filter((p) => p.comparison);
  if (!both.length) return null;
  const all = (key) => mergeProblems(both.map((p) => ({ name: p.name, problems: p.comparison[key] })));
  const sum = (of) => both.reduce((n, p) => n + of(p.comparison), 0);
  const widths = (key) => both.flatMap((p) => (p.comparison.widths?.[key] ?? []).map((w) => ({ ...w, page: p.name })));
  return {
    fixed: all('fixed'), added: all('added'), left: all('left'),
    good: { before: sum((c) => c.good.before), after: sum((c) => c.good.after) }, compared: sum((c) => c.pairs.length),
    unseen: [...new Set(both.flatMap((p) => p.comparison.unseen))],
    widths: both.some((p) => p.comparison.widths) ? { fixed: widths('fixed'), added: widths('added') } : null,
    without: pages.filter((p) => !p.comparison && !p.error).map((p) => p.name),
  };
}

/** Everything about many pages together: the problems, what changed, one picture and one report. */
export async function summarize(browser, url, pages, { picture = true, report = false, engine = 'chrome' } = {}) {
  const problems = mergeProblems(pages);
  const unopened = mergeUnopened(pages);
  const comparison = mergeComparisons(pages);
  const widths = pages.some((p) => p.widths) ? pages.flatMap((p) => (p.widths ?? []).map((w) => ({ page: p.name, ...w }))) : null;
  return {
    problems, comparison, widths, unopened,
    picture: picture ? await draw(browser, (artist) => drawPages(artist, { url, pages, problems, engine: ENGINES[engine] })) : null,
    report: report ? drawReport({ url, results: pages.flatMap((p) => p.run?.results ?? []), problems, breaks: widths, comparison, unopened, engine: ENGINES[engine], pages }) : null,
  };
}
