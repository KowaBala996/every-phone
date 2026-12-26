import { spread, verdict } from './comparison.js';
import { cssFor, stateOf } from './group.js';
import { onPages, sayPage, sayUnopened } from './say.js';
import { RULES } from './rules.js';
import { esc, title } from './text.js';

/** A few screens of a page: one for each different set of problems, or one that is fine. With many pages, all of them would make a file too large to send. */
export function telling(results, most = 4) {
  const rulesOf = (s) => (s.error ? 'x' : [...new Set(s.findings.map((f) => f.rule))].sort().join());
  const seen = new Set();
  const bad = results.filter((s) => { const key = rulesOf(s); if (!key || seen.has(key)) return false; seen.add(key); return true; });
  const rank = (s) => (s.error ? -1 : Math.min(...s.findings.map((f) => Object.keys(RULES).indexOf(f.rule))));
  return bad.length ? bad.sort((a, b) => rank(a) - rank(b)).slice(0, most) : results.filter((s) => s.width === 390).concat(results).slice(0, 1);
}

/**
 * One HTML file with everything in it: no script, nothing loaded from elsewhere, readable on a phone.
 * With `pages` (what checkPages() returns) the problems are those of all pages together.
 */
export function drawReport({ url, results, problems, breaks, comparison, engine = 'Chrome', pages = null, unopened = [] }) {
  const errors = problems.filter((p) => p.level === 'error').length;
  const warnings = problems.length - errors;
  const good = results.filter((s) => !s.error && !s.findings.some((f) => RULES[f.rule].level === 'error')).length;
  const total = pages ? new Set(results.map((s) => `${s.width}x${s.height}`)).size : results.length;
  const blocks = [...new Set(problems.map((p) => p.rule))].map((rule) => {
    const list = problems.filter((p) => p.rule === rule);
    const item = (p) => `<li><p>${esc(p.detail || 'The page')}${p.menu ? `, when "${esc(p.menu)}" is open` : ''}</p>${p.selector ? `<code>${esc(p.selector)}</code>` : ''}<small>${pages ? `${esc(onPages(p.pages, pages.length, 8, 'On'))}<br>` : ''}${p.screens.length === total ? 'On every screen' : esc(p.screens.map((s) => s.replace('x', '\u00a0×\u00a0')).join(', '))}</small></li>`;
    const css = cssFor(list, 12, 12);
    return `<section class="${list[0].level}"><h3>${esc(list[0].title)}</h3><p class="fix"><b>Fix:</b> ${esc(list[0].fix)}</p>${css ? `<p class="fix">This CSS put it right when it was tried on the page:</p><pre>${esc(css)}</pre>` : ''}<ul>${list.slice(0, 5).map(item).join('')}</ul>${list.length > 5 ? `<details><summary>${list.length - 5} more</summary><ul>${list.slice(5).map(item).join('')}</ul></details>` : ''}</section>`;
  }).join('');
  const screen = (s) => {
    const rules = Object.keys(RULES).filter((r) => s.findings.some((f) => f.rule === r));
    const bad = s.error || rules.some((r) => RULES[r].level === 'error');
    const state = bad ? 'error' : rules.length ? 'warning' : 'ok';
    return `<figure class="${state}">${s.shot ? `<img src="data:image/jpeg;base64,${s.shot.toString('base64')}" width="${s.width}" height="${s.height}" alt="The page on ${esc(s.name)}">` : ''}<figcaption><b>${bad ? '✗' : rules.length ? '!' : '✓'} ${esc(s.name)}</b><small>${s.width} × ${s.height}</small>${s.error ? `<small>${esc(s.error)}</small>` : rules.map((r) => `<small>${esc(RULES[r].title)}</small>`).join('')}</figcaption></figure>`;
  };
  const widths = !breaks ? '' : `<h2>Widths</h2>${breaks.length ? `<ul class="widths">${breaks.map((b) => `<li><b>${b.from === b.to ? b.from : `${b.from} to ${b.to}`} px</b> ${b.page ? `${esc(b.page)}: ` : ''}${esc(RULES[b.rule].title)}${b.selector ? `<code>${esc(b.selector)}</code>` : ''}</li>`).join('')}</ul>` : '<p>Nothing breaks at any width.</p>'}`;
  const change = (state, name, items) => (items.length ? `<section class="${state}"><h3>${items.length} ${name}</h3><ul>${items.map((p) => `<li><p>${esc(p.title)}</p>${p.detail ? `<small>${esc(p.detail)}${p.menu ? `, when "${esc(p.menu)}" is open` : ''}</small>` : ''}${p.screensBefore && spread(p) ? `<small>${spread(p)}</small>` : ''}${p.pages ? `<small>${esc(onPages(p.pages, pages.length, 8, 'On'))}</small>` : ''}</li>`).join('')}</ul></section>` : '');
  const px = (list) => list.map((b) => `${b.from === b.to ? b.from : `${b.from} to ${b.to}`} px`).join(', ');
  const changes = !comparison ? '' : `<h2>What changed</h2><p class="sum">Screens without errors: <b>${comparison.good.before} before, ${comparison.good.after} after</b>, of ${comparison.compared ?? comparison.pairs.length} compared.</p><br>${change('ok', 'fixed', comparison.fixed)}${change(comparison.added.some((p) => p.level === 'error') ? 'error' : 'warning', 'new', comparison.added)}${change('warning', 'still there', comparison.left)}${comparison.widths?.fixed.length ? `<p>Widths fixed: ${px(comparison.widths.fixed)}</p>` : ''}${comparison.widths?.added.length ? `<p>New widths that break: ${px(comparison.widths.added)}</p>` : ''}`;
  const half = (s, label) => `<div class="${stateOf(s)}">${s.shot ? `<img src="data:image/jpeg;base64,${s.shot.toString('base64')}" width="${s.width}" height="${s.height}" alt="${label}: the page on ${esc(s.name)}">` : ''}<b>${label}</b><small>${verdict(s)}</small></div>`;
  const both = (p) => `<figure><figcaption><b>${esc(p.after.name)}</b><small>${p.after.width} × ${p.after.height}</small></figcaption><div class="pair">${half(p.before, 'Before')}${half(p.after, 'After')}</div></figure>`;
  const pagePart = (p) => {
    const bad = p.error || p.problems.some((q) => q.level === 'error') || p.widths?.length;
    const shown = p.run ? telling(p.run.results) : [];
    return `<details class="page"><summary><span class="${bad ? 'error' : p.problems.length ? 'warning' : 'ok'}"><b>${bad ? '✗' : p.problems.length ? '!' : '✓'} ${esc(p.name)}</b> <small>${esc(sayPage(p))}</small></span></summary>${p.problems.length ? `<ul>${p.problems.map((q) => `<li><p>${esc(q.title)}</p><small>${esc(q.detail)}</small></li>`).join('')}</ul>` : ''}<div class="screens">${shown.map(screen).join('')}</div></details>`;
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title(url))}: every-phone report</title><style>
:root{color-scheme:light dark;--bg:#f3f4f6;--card:#fff;--text:#111827;--soft:#4b5563;--line:#d1d5db;--error:#be123c;--warning:#b45309;--ok:#15803d}
@media (prefers-color-scheme:dark){:root{--bg:#0f1419;--card:#1b222b;--text:#e8ebef;--soft:#a9b4c0;--line:#36414d;--error:#fb7185;--warning:#fbbf24;--ok:#4ade80}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,sans-serif}main{max-width:1100px;margin:auto;padding:24px 16px 48px}
h1{margin:0;font-size:clamp(24px,6vw,36px);line-height:1.2;overflow-wrap:anywhere}h2{margin:40px 0 14px;font-size:22px}h3{margin:0;font-size:18px;line-height:1.35}p{margin:0}
.sum{margin-top:8px;color:var(--soft)}.sum b{color:var(--text)}small{display:block;color:var(--soft);font-size:14px}
section{margin-bottom:14px;padding:16px;background:var(--card);border:1px solid var(--line);border-left:5px solid var(--error);border-radius:10px}section.warning{border-left-color:var(--warning)}section.ok{border-left-color:var(--ok)}
.fix{margin-top:6px}ul{margin:12px 0 0;padding:0;list-style:none}li{padding:10px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}code{display:block;color:var(--soft);font:14px/1.45 ui-monospace,Consolas,monospace;overflow-wrap:anywhere}
pre{margin:8px 0 0;padding:12px;background:var(--bg);border-radius:8px;font:14px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
summary{display:flex;align-items:center;min-height:44px;cursor:pointer;font-weight:600}.widths{margin:0;padding:4px 16px;background:var(--card);border:1px solid var(--line);border-radius:10px}.widths li:first-child{border-top:0}
.screens{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:24px 20px;align-items:start}figure{margin:0;min-width:0}img{display:block;max-width:100%;width:auto;height:auto;max-height:460px;border:3px solid var(--ok);border-radius:10px;background:#fff}
.error img{border-color:var(--error)}.warning img{border-color:var(--warning)}figcaption{margin-top:8px}.ok b{color:var(--ok)}.error figcaption b{color:var(--error)}.warning figcaption b{color:var(--warning)}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}.pair>div{min-width:0}
.page{margin-bottom:10px;padding:4px 16px;background:var(--card);border:1px solid var(--line);border-radius:10px;overflow-wrap:anywhere}.page[open]{padding-bottom:16px}.page .screens{margin-top:16px}summary .ok b{color:var(--ok)}summary .warning b{color:var(--warning)}summary .error b{color:var(--error)}
footer{margin-top:40px;color:var(--soft);font-size:14px}
</style></head><body><main>
<h1>${esc(title(url))}</h1><p class="sum">${pages ? `<b>${pages.filter((p) => !p.error && !p.problems.some((q) => q.level === 'error')).length} of ${pages.length}</b> pages` : `<b>${good} of ${results.length}</b> screens`} without errors · ${errors} ${errors === 1 ? 'error' : 'errors'} · ${warnings} ${warnings === 1 ? 'warning' : 'warnings'}</p>
${changes}<h2>${comparison ? 'Problems now' : 'Problems'}</h2>${blocks || '<p>No problems found.</p>'}
${unopened.length ? `<h2>Not checked</h2><ul class="widths">${unopened.map((u) => `<li>${esc(sayUnopened(u, total, pages?.length))}.</li>`).join('')}</ul>` : ''}
${widths}
${pages ? `<h2>Pages</h2>${pages.map(pagePart).join('')}` : `<h2>Screens</h2><div class="screens">${comparison ? comparison.pairs.map(both).join('') + results.filter((s) => !comparison.pairs.some((p) => p.after.width === s.width && p.after.height === s.height)).map(screen).join('') : results.map(screen).join('')}</div>`}
<footer>Checked with every-phone in ${engine}. A box marks the main problem on each screen. A real iPhone can still behave differently.</footer>
</main></body></html>
`;
}
