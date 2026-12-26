import { ENGINES } from './browser.js';
import { byRank, group, sameNumbers, stateOf } from './group.js';
import { RULES } from './rules.js';
import { sizeOf } from './screens.js';

// What makes a page too wide changes once the widest thing is fixed, but for the reader it is still one problem.
const exact = (p) => (p.rule === 'sideways-scroll' ? `${p.rule}|${p.menu ?? ''}` : `${p.rule}|${p.menu ?? ''}|${sameNumbers(p.detail)}|${p.selector}`);
// A fix often puts a new box around an element. It is the same element when its own part of the path is the same.
const moved = (p) => `${p.rule}|${p.menu ?? ''}|${sameNumbers(p.detail)}|${p.selector.split(' > ').pop()}`;
// A new label, or an advert that says something else each time, in the same place.
const reworded = (p) => `${p.rule}|${p.menu ?? ''}|${p.selector || p.detail}`;

function merge(problems) {
  const all = new Map();
  for (const p of problems) {
    const same = all.get(exact(p));
    if (same) same.screens = [...new Set([...same.screens, ...p.screens])];
    else all.set(exact(p), { ...p });
  }
  return [...all.values()];
}

/** What is gone, what is new, and what is still there: { fixed, added, left: [{ ...problem, screensBefore }] }. */
export function compare(before, after) {
  let fixed = merge(before);
  let added = merge(after);
  const left = [];
  for (const key of [exact, moved, reworded]) {
    const waiting = new Map();
    for (const p of fixed) waiting.set(key(p), [...(waiting.get(key(p)) ?? []), p]);
    added = added.filter((p) => {
      const old = waiting.get(key(p))?.shift();
      if (old) left.push({ ...p, screensBefore: old.screens });
      return !old;
    });
    fixed = [...waiting.values()].flat();
  }
  return { fixed: fixed.sort(byRank), added: added.sort(byRank), left: left.sort(byRank) };
}

/**
 * Compares two checks of a page. Only screens that loaded both times count:
 * a page that did not load has no problems to find, and that must not look like a fix.
 */
export function compareRuns(before, after) {
  if ((before.engine ?? 'chrome') !== (after.engine ?? 'chrome')) throw new Error(`The check before was made in ${ENGINES[before.engine ?? 'chrome']} and this one in ${ENGINES[after.engine ?? 'chrome']}. Use the same for both.`);
  const old = new Map(before.results.filter((s) => !s.error).map((s) => [sizeOf(s), s]));
  const pairs = after.results.filter((s) => !s.error && old.has(sizeOf(s))).map((s) => ({ before: old.get(sizeOf(s)), after: s }));
  if (!pairs.length) throw new Error('There is nothing to compare: no screen was checked both before and after.');
  // Before 0.9 only menus were opened, and less was looked at in them.
  const older = before.menus && after.menus && before.opens?.length < after.opens?.length;
  const menus = before.menus && after.menus && !older;
  // A saved check from an older version did not look for everything. What it could not see is not new.
  const unseen = before.rules ? Object.keys(RULES).filter((rule) => !before.rules.includes(rule)) : [];
  const seen = (s) => ({ ...s, findings: s.findings.filter((f) => (menus || !f.menu) && !unseen.includes(f.rule)) });
  for (const pair of pairs) { pair.before = seen(pair.before); pair.after = seen(pair.after); }
  const good = (when) => pairs.filter((p) => stateOf(p[when]) !== 'error').length;
  return {
    ...compare(group(pairs.map((p) => p.before)), group(pairs.map((p) => p.after))),
    pairs,
    good: { before: good('before'), after: good('after') },
    skipped: after.results.length - pairs.length,
    unseen: [...unseen, ...(older ? ['menus, tabs and dialogs'] : [])],
    widths: before.breaks && after.breaks ? compareWidths(before.breaks, after.breaks) : null,
    page: before.page,
    date: before.date,
  };
}

/** The widths that broke before and are fine now, and the other way round. */
export function compareWidths(before, after) {
  const widthsOf = (list, rule) => new Set(list.filter((b) => b.rule === rule).flatMap((b) => Array.from({ length: b.to - b.from + 1 }, (_, i) => b.from + i)));
  const without = (a, b, rule) => {
    const ranges = [];
    for (const w of [...a].filter((x) => !b.has(x)).sort((x, y) => x - y)) {
      if (ranges.at(-1)?.to === w - 1) ranges.at(-1).to = w; else ranges.push({ rule, from: w, to: w });
    }
    return ranges;
  };
  const result = { fixed: [], added: [] };
  for (const rule of new Set([...before, ...after].map((b) => b.rule))) {
    const [a, b] = [widthsOf(before, rule), widthsOf(after, rule)];
    result.fixed.push(...without(a, b, rule));
    result.added.push(...without(b, a, rule));
  }
  return result;
}
