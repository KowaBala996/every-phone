import { OPENS } from './open.js';
import { RULES } from './rules.js';
import { title } from './text.js';

// Files saved before 0.7 do not say what was looked for, and these came later.
const SINCE_07 = ['low-contrast', 'no-name'];

/** A check as text, to compare with later. It has the pictures, but no folder names. */
export function pack(run) { return JSON.stringify(toData(run)); }

/** Checks of several pages in one file. */
export function packPages(runs) { return JSON.stringify({ everyPhone: 2, date: new Date().toISOString(), pages: runs.map(toData) }); }

function toData({ url, engine, menus, results, breaks }) {
  const screens = results.map(({ name, width, height, tablet, error, findings, shot }) => ({
    name, width, height, tablet, error, findings: findings.map(({ rule, detail, selector, menu, kind }) => ({ rule, detail, selector, menu, kind })), shot: shot?.toString('base64') ?? null,
  }));
  return { everyPhone: 1, page: title(url), date: new Date().toISOString(), engine, menus, opens: OPENS, rules: Object.keys(RULES), screens, widths: breaks };
}

/** Reads it back. The file may come from someone else, so nothing in it is trusted. */
export function unpack(text, name = 'This file') {
  const list = unpackPages(text, name);
  if (list.length > 1) throw new Error(`${name} has the checks of ${list.length} pages.`);
  return list[0];
}

/** The same for a file with one page or with several. */
export function unpackPages(text, name = 'This file') {
  const bad = () => new Error(`${name} is not a file saved by every-phone. Make one with --save.`);
  let data;
  try { data = JSON.parse(text); } catch { throw bad(); }
  if (data?.everyPhone > 2) throw new Error(`${name} was saved by a newer every-phone. Update with: npx every-phone@latest`);
  if (data?.everyPhone !== 2) return [toRun(data, bad)];
  if (!Array.isArray(data.pages) || !data.pages.length) throw bad();
  return data.pages.map((page) => toRun(page, bad));
}

function toRun(data, bad) {
  const size = (n) => Number.isInteger(n) && n > 0 && n < 10000;
  const words = (t) => typeof t === 'string';
  const known = (f) => words(f?.rule) && Object.hasOwn(RULES, f.rule);
  if (data?.everyPhone !== 1 || !words(data.page) || !Array.isArray(data.screens)) throw bad();
  const results = data.screens.map((s) => {
    if (!words(s?.name) || !size(s.width) || !size(s.height) || !Array.isArray(s.findings)) throw bad();
    const findings = s.findings.filter((f) => known(f) && words(f.detail) && words(f.selector)).map(({ rule, detail, selector, menu, kind }) => ({ rule, detail, selector, ...(words(menu) && { menu }), ...(OPENS.includes(kind) && { kind }) }));
    return { name: s.name, width: s.width, height: s.height, error: words(s.error) ? s.error : null, findings, shot: words(s.shot) ? Buffer.from(s.shot, 'base64') : null };
  });
  const breaks = Array.isArray(data.widths) ? data.widths.filter((b) => known(b) && size(b.from) && size(b.to) && b.from <= b.to) : null;
  const date = new Date(data.date);
  return { page: data.page, engine: data.engine === 'webkit' ? 'webkit' : 'chrome', date: Number.isNaN(date.getTime()) ? null : date, menus: data.menus !== false, opens: OPENS.filter((kind) => (Array.isArray(data.opens) ? data.opens.includes(kind) : kind === 'menu')), rules: Object.keys(RULES).filter((rule) => (Array.isArray(data.rules) ? data.rules.includes(rule) : !SINCE_07.includes(rule))), results, breaks };
}
