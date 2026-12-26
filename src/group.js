import { RULES } from './rules.js';
import { sizeOf } from './screens.js';

const RANK = Object.keys(RULES);
export const sameNumbers = (detail) => detail.replace(/[\d.]+/g, '#');
export const byRank = (a, b) => RANK.indexOf(a.rule) - RANK.indexOf(b.rule);

/** The CSS that worked on the most screens, and those screens. */
function best(list) {
  const by = new Map();
  for (const { selector, css, screen } of list) {
    const same = by.get(selector + css) ?? { selector, css, screens: [] };
    if (!same.screens.includes(screen)) same.screens.push(screen);
    by.set(selector + css, same);
  }
  return [...by.values()].sort((a, b) => b.screens.length - a.screens.length)[0];
}

/** The CSS for a list of findings, ready to copy. Elements that need the same are put together. */
export function cssFor(problems, most = 4, names = 4) {
  const rules = new Map();
  for (const { code, screens } of problems) {
    if (!code) continue;
    const not = code.not ?? [];
    const note = not.length ? ` /* not on ${not.length > 3 ? `${not.length} of ${screens.length} screens` : not.join(', ')} */` : '';
    const key = code.css + note;
    rules.set(key, { css: code.css, note, selectors: (rules.get(key)?.selectors ?? new Set()).add(code.selector) });
  }
  const list = (all) => all.slice(0, names).join(',\n') + (all.length > names ? ` /* and ${all.length - names} more: --json has them all */` : '');
  return [...rules.values()].sort((a, b) => b.selectors.size - a.selectors.size).slice(0, most).map(({ css, note, selectors }) => `${list([...selectors])} {${note}\n${css.split('; ').map((line) => `  ${line.replace(/;?$/, ';')}`).join('\n')}\n}`).join('\n');
}

/** Puts the same finding on several screens into one line. Sizes differ per screen, so numbers are ignored. */
export function group(results) {
  const groups = new Map();
  const codes = new Map();
  const failed = new Map();
  for (const screen of results) {
    for (const finding of screen.findings) {
      const same = `${finding.rule}|${finding.selector}|${finding.menu ?? ''}|${sameNumbers(finding.detail)}`;
      const entry = groups.get(same) ?? { rule: finding.rule, ...RULES[finding.rule], detail: finding.detail, selector: finding.selector, menu: finding.menu, ...(finding.kind && { kind: finding.kind }), screens: [] };
      if (!entry.screens.includes(sizeOf(screen))) entry.screens.push(sizeOf(screen));
      if (finding.code) (codes.get(entry) ?? codes.set(entry, []).get(entry)).push({ ...finding.code, screen: sizeOf(screen) });
      else if (!finding.late) (failed.get(entry) ?? failed.set(entry, new Set()).get(entry)).add(sizeOf(screen));
      groups.set(same, entry);
    }
  }
  for (const [entry, list] of codes) {
    const { selector, css, screens } = best(list);
    // Where it was tried and did not help, or something else did.
    const not = entry.screens.filter((s) => !screens.includes(s) && (failed.get(entry)?.has(s) || list.some((c) => c.screen === s)));
    entry.code = { selector, css, screens, ...(not.length && { not }) };
  }
  return [...groups.values()].sort((a, b) => byRank(a, b) || b.screens.length - a.screens.length);
}

/** What could not be opened, and on which screens: [{ kind, name, screens }]. */
export function groupUnopened(results) {
  const all = new Map();
  for (const screen of results) {
    for (const { kind, name } of screen.unopened ?? []) {
      const entry = all.get(kind + name) ?? { kind, name, screens: [] };
      if (!entry.screens.includes(sizeOf(screen))) entry.screens.push(sizeOf(screen));
      all.set(kind + name, entry);
    }
  }
  return [...all.values()];
}

/** "error", "warning" or "ok": the colour of a screen. */
export function stateOf(screen) {
  if (screen.error || screen.findings.some((f) => RULES[f.rule].level === 'error')) return 'error';
  return screen.findings.length ? 'warning' : 'ok';
}
