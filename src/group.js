import { RULES } from './rules.js';
import { sizeOf } from './screens.js';

const RANK = Object.keys(RULES);
export const sameNumbers = (detail) => detail.replace(/[\d.]+/g, '#');
export const byRank = (a, b) => RANK.indexOf(a.rule) - RANK.indexOf(b.rule);

/** Puts the same finding on several screens into one line. Sizes differ per screen, so numbers are ignored. */
export function group(results) {
  const groups = new Map();
  for (const screen of results) {
    for (const finding of screen.findings) {
      const same = `${finding.rule}|${finding.selector}|${finding.menu ?? ''}|${sameNumbers(finding.detail)}`;
      const entry = groups.get(same) ?? { rule: finding.rule, ...RULES[finding.rule], detail: finding.detail, selector: finding.selector, menu: finding.menu, ...(finding.kind && { kind: finding.kind }), screens: [] };
      if (!entry.screens.includes(sizeOf(screen))) entry.screens.push(sizeOf(screen));
      groups.set(same, entry);
    }
  }
  return [...groups.values()].sort((a, b) => byRank(a, b) || b.screens.length - a.screens.length);
}

/** "error", "warning" or "ok": the colour of a screen. */
export function stateOf(screen) {
  if (screen.error || screen.findings.some((f) => RULES[f.rule].level === 'error')) return 'error';
  return screen.findings.length ? 'warning' : 'ok';
}
