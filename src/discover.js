import { openPhone } from './phone.js';

// Opening one of these could end the login or change something. The words are looked for in the address and in the text of the link.
const ACTS = String.raw`log[-_ ]?(?:out|off)|sign[-_ ]?out|delete|remove|destroy|erase|cancel|unsubscribe|deactivate|disable|revoke|reset|approve|reject|impersonate|add[-_ ]?to[-_ ]?(?:cart|basket|bag|wishlist)|abmelden|löschen|d[ée]connexion|supprimer|cerrar[-_ ]?sesi[oó]n|eliminar`;
const IN_ADDRESS = new RegExp(String.raw`(?:^|[/?&=._-])(?:${ACTS})(?:$|[/?&=._-])`, 'i');
const IN_TEXT = new RegExp(String.raw`^\W*(?:${ACTS})(?![\p{L}])`, 'iu');
const PAGE = /\.(?:html?|php|aspx?|jsp)$/i;

const VISITS = 60; // how many pages are opened to look for links, at most
const AT_ONCE = 3;
const TRY = 3; // so many of the same family are opened before the rest is taken to look the same

/** The links that lead to another page of the same site and are safe to open. `links` is [{ href, text, act }]. */
export function follow(links, start) {
  const from = new URL(start);
  const folder = from.href.slice(0, from.href.lastIndexOf('/') + 1);
  const found = new Set();
  for (const { href, text, act } of links) {
    let url;
    try { url = new URL(href, from); } catch { continue; }
    if (from.protocol === 'file:' ? !url.href.startsWith(folder) : url.origin !== from.origin) continue;
    let plain = url.pathname + url.search;
    try { plain = decodeURIComponent(plain); } catch { /* a stray % in the address */ }
    if (act || IN_ADDRESS.test(plain) || IN_TEXT.test(text ?? '')) continue;
    if (/\.[a-z][a-z0-9]{1,4}$/i.test(url.pathname) && !PAGE.test(url.pathname)) continue; // a PDF, a picture
    found.add(tidy(url));
  }
  return [...found];
}

/** One address for one page: without the place on the page, and without what only counts visitors. */
export function tidy(address) {
  const url = new URL(address);
  url.hash = '';
  for (const name of [...url.searchParams.keys()]) if (/^(?:utm_.*|fbclid|gclid|ref)$/i.test(name)) url.searchParams.delete(name);
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
  return url.href;
}

/** Pages of one family are often the same page with other content: /products/1 and /products/2, or /list?page=1 and /list?page=2. */
function family(address) {
  const { pathname, search } = new URL(address);
  return search ? `${pathname}?` : pathname.slice(0, pathname.lastIndexOf('/') + 1);
}

/** How alike two pages are built, from 0 to 1. */
export function alike(a, b) {
  const [x, y] = [new Set(a), new Set(b)];
  const both = [...x].filter((part) => y.has(part)).length;
  return both / (x.size + y.size - both || 1);
}

/** Runs in the page: its links, and how its own part (without header, menu and footer) is built. */
function look() {
  const links = [...document.querySelectorAll('a[href]')].map((a) => ({
    href: a.href, text: (a.innerText || a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 60),
    act: a.hasAttribute('download') || a.hasAttribute('data-method') || a.hasAttribute('data-confirm') || /confirm\s*\(/.test(a.getAttribute('onclick') ?? ''),
  }));
  const name = (el) => el.tagName.toLowerCase() + [...el.classList].filter((c) => !/\d{2,}/.test(c)).sort().map((c) => `.${c}`).join('') + (el.matches('input') ? `[${el.type}]` : '');
  const main = document.querySelector('main,[role=main]');
  const parts = [...(main ?? document.body).querySelectorAll('*')].filter((el) => main || !el.closest('header,nav,footer,aside,script,style,template')).slice(0, 4000);
  return { links, build: [...new Set(parts.map((el) => `${name(el.parentElement)}>${name(el)}`))] };
}

/**
 * Finds the pages of a site by following its links, and keeps one of each kind.
 * Returns { pages, like: [{ url, as }], broken: [{ url, message }], more }: `more` is how many addresses were left when `most` was reached.
 */
export async function findPages(browser, start, { most = 20, timeout = 30000, session, onPage = () => {} } = {}) {
  const pages = [];
  const like = [];
  const broken = [];
  const known = new Set([tidy(start)]);
  const landed = new Set();
  const families = new Map(); // family -> { opened, kinds }
  let queue = [tidy(start)];
  let site = null;
  let visits = 0;

  const visit = async (url) => {
    let context;
    try {
      let page;
      ({ context, page } = await openPhone(browser, url, { width: 390, height: 844 }, timeout, session));
      return { url, end: tidy(page.url()), ...await page.evaluate(look) };
    } catch (error) {
      return { url, message: String(error?.message ?? error).split('\n')[0] };
    } finally { await context?.close(); }
  };
  /** Three of a family looked the same, so the others are not opened. */
  const settled = (url) => {
    const f = families.get(family(url));
    return f && family(url) !== '/' && f.opened >= TRY && f.kinds.size === 1 ? [...f.kinds][0] : null;
  };

  while (queue.length && pages.length < most && visits < VISITS) {
    const next = [];
    while (queue.length && next.length < Math.min(AT_ONCE, VISITS - visits)) {
      const url = queue.shift();
      const as = settled(url);
      if (as) like.push({ url, as }); else next.push(url);
      if (!site) break; // the first page says where the site really is
    }
    visits += next.length;
    for (const seen of await Promise.all(next.map(visit))) {
      if (seen.message) {
        if (!site) throw new Error(seen.message);
        if (!/Download is starting|ERR_ABORTED/.test(seen.message)) broken.push({ url: seen.url, message: seen.message });
        continue;
      }
      site ??= seen.end;
      if (landed.has(seen.end) || !follow([{ href: seen.end }], site).length && seen.end !== site) continue; // the same page again, or another site
      landed.add(seen.end);
      known.add(seen.end);

      const group = family(seen.end);
      const same = pages.find((p) => {
        // At the top of a site every page is usually a page of its own, so there it takes more to call two the same.
        const near = group === family(p.url) && group !== '/' || group === `${new URL(p.url).pathname}?`;
        return near ? alike(p.build, seen.build) >= 0.8 : seen.build.length >= 12 && alike(p.build, seen.build) >= 0.95;
      });
      if (same) like.push({ url: seen.end, as: same.url });
      else if (pages.length < most) { pages.push({ url: seen.end, build: seen.build }); onPage(seen.end); } else queue.unshift(seen.end);
      const f = families.get(group) ?? { opened: 0, kinds: new Set() };
      f.opened++;
      f.kinds.add(same?.url ?? seen.end);
      families.set(group, f);

      for (const url of follow(seen.links, site)) if (!known.has(url)) { known.add(url); queue.push(url); }
    }
  }
  queue = queue.filter((url) => { const as = settled(url); if (as) like.push({ url, as }); return !as; });
  return { pages: pages.map((p) => p.url), like, broken, more: queue.length };
}
