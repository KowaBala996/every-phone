import { inspect } from './inspect.js';
import { openPhone } from './phone.js';

export const WIDTHS = { from: 320, to: 1280 };
const STEP = 24;
const PAGES = 3;
const HEIGHT = 900;

/**
 * Finds the widths at which the page breaks, to the pixel: [{ rule, from, to, detail, selector }].
 * It makes one window wider and wider, looks closer where something changes, and then loads the page again
 * inside every range it found, so that a page caught in the middle of a change is not reported.
 */
export async function findWidths(browser, url, { from = WIDTHS.from, to = WIDTHS.to, timeout = 30000, session } = {}) {
  const phones = await Promise.all(Array.from({ length: PAGES }, () => openPhone(browser, url, { width: from, height: HEIGHT, tablet: false }, timeout, session)));
  const seen = new Map(); // width -> Map(key -> finding)
  const probe = async (page, width) => {
    if (seen.has(width)) return;
    await page.setViewportSize({ width, height: HEIGHT });
    await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => setTimeout(done, 80)); }));
    const found = await page.evaluate(inspect, { W: width, H: HEIGHT, phase: 'width' });
    seen.set(width, new Map(found.map((f) => [keyOf(f), f])));
  };
  const probeAll = async (list) => {
    const queue = [...new Set(list)].filter((w) => w >= from && w <= to && !seen.has(w)).sort((a, b) => a - b);
    const size = Math.ceil(queue.length / PAGES) || 1;
    await Promise.all(phones.map(async ({ page }, i) => { for (const w of queue.slice(i * size, (i + 1) * size)) await probe(page, w); }));
  };
  try {
    const steps = [to];
    for (let w = from; w < to; w += STEP) steps.push(w);
    // The page's own breakpoints are where layouts change, so both sides of each are tried as well.
    for (const b of await phones[0].page.evaluate(ownBreakpoints)) steps.push(b - 1, b, b + 1);
    await probeAll(steps);

    // Halve the gap wherever a problem appears or goes away, until the two sides are neighbours.
    for (;;) {
      const widths = [...seen.keys()].sort((a, b) => a - b);
      const middle = [];
      for (let i = 1; i < widths.length; i++) {
        const [a, b] = [widths[i - 1], widths[i]];
        if (b - a > 1 && differ(seen.get(a), seen.get(b))) middle.push(Math.floor((a + b) / 2));
      }
      if (!middle.length) break;
      await probeAll(middle);
    }
    const ranges = toRanges(seen);
    const real = await Promise.all(phones.map(async (_, i) => {
      const kept = [];
      for (let n = i; n < ranges.length; n += PAGES) if (await happensOnLoad(browser, url, ranges[n], timeout, session)) kept.push(ranges[n]);
      return kept;
    }));
    return real.flat().sort((a, b) => a.from - b.from || a.to - b.to);
  } finally {
    await Promise.all(phones.map(({ context }) => context.close()));
  }
}

// What makes a page too wide can differ from width to width, but for the reader it is one problem.
const keyOf = (f) => (f.rule === 'sideways-scroll' ? f.rule : `${f.rule}|${f.selector}`);
const differ = (a, b) => [...a.keys()].some((k) => !b.has(k)) || [...b.keys()].some((k) => !a.has(k));

export function toRanges(seen) {
  const widths = [...seen.keys()].sort((a, b) => a - b);
  const ranges = [];
  const open = new Map();
  for (const width of widths) {
    const now = seen.get(width);
    for (const [key, range] of open) if (now.has(key)) range.to = width; else open.delete(key);
    for (const [key, { rule, detail, selector }] of now) {
      if (open.has(key)) continue;
      const range = { rule, from: width, to: width, detail, selector };
      open.set(key, range);
      ranges.push(range);
    }
  }
  return ranges;
}

async function happensOnLoad(browser, url, range, timeout, session) {
  const width = Math.floor((range.from + range.to) / 2);
  const { context, page } = await openPhone(browser, url, { width, height: HEIGHT }, timeout, session);
  try {
    const found = await page.evaluate(inspect, { W: width, H: HEIGHT, phase: 'width' });
    return found.some((f) => keyOf(f) === keyOf(range));
  } finally {
    await context.close();
  }
}

/** Runs in the page: the widths in its own media queries, in px. Style sheets from other sites cannot be read. */
function ownBreakpoints() {
  const found = new Set();
  const em = 16; // media queries always use the browser's own font size
  const read = (rules) => {
    for (const rule of rules ?? []) {
      if (rule.media) for (const [, n, unit] of rule.media.mediaText.matchAll(/([\d.]+)(px|r?em)/g)) found.add(Math.round(n * (unit === 'px' ? 1 : em)));
      if (rule.cssRules) read(rule.cssRules);
      if (rule.styleSheet) { try { read(rule.styleSheet.cssRules); } catch { /* from another site */ } }
    }
  };
  for (const sheet of document.styleSheets) { try { read(sheet.cssRules); } catch { /* from another site */ } }
  return [...found].slice(0, 40);
}
