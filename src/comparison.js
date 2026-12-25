import { stateOf } from './group.js';
import { drawSheet } from './picture.js';
import { RULES } from './rules.js';
import { esc, title } from './text.js';

const SCALE = 0.28;
const LIST = 6;
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What one screen says under its picture. */
export function verdict(screen) {
  const errors = screen.findings.filter((f) => RULES[f.rule].level === 'error').length;
  if (errors) return count(errors, 'error');
  return screen.findings.length ? count(screen.findings.length, 'warning') : 'No problems';
}

/** "on 3 screens, was 15", or nothing when it did not change. */
export function spread({ screens, screensBefore }) {
  const same = screens.length === screensBefore.length && screens.every((s) => screensBefore.includes(s));
  return same ? '' : `now on ${count(screens.length, 'screen')}, was ${screensBefore.length}`;
}

/** Lays each screen out twice, before and after, on one sheet and photographs it. */
export async function drawComparison(browser, { url, comparison, engine = 'Chrome' }) {
  const { pairs, fixed, added, left, good, widths, skipped, page } = comparison;
  const shot = (s, label) => `<div class="${stateOf(s)}" style="width:${Math.round(s.width * SCALE)}px"><div class="shot" style="height:${Math.round(s.height * SCALE)}px">${s.shot ? `<img src="data:image/jpeg;base64,${s.shot.toString('base64')}">` : ''}</div><b>${label}</b><span>${verdict(s)}</span></div>`;
  const pair = (p) => `<figure style="width:${Math.round(p.after.width * SCALE) * 2 + 10}px"><figcaption><b>${esc(p.after.name)}</b> <span>${p.after.width} × ${p.after.height}</span></figcaption><div class="pair">${shot(p.before, 'Before')}${shot(p.after, 'After')}</div></figure>`;
  const list = (state, name, items, none) => `<div class="list ${state}"><h2>${items.length} ${name}</h2>${items.length ? `<ul>${items.slice(0, LIST).map((p) => `<li><b>${esc(p.title)}</b>${p.detail ? ` ${esc(p.detail)}` : ''}${p.menu ? `, when "${esc(p.menu)}" is open` : ''}${p.screensBefore && spread(p) ? ` <i>(${spread(p)})</i>` : ''}</li>`).join('')}${items.length > LIST ? `<li>and ${items.length - LIST} more</li>` : ''}</ul>` : `<p>${none}</p>`}</div>`;
  const px = (b) => `${b.from === b.to ? b.from : `${b.from} to ${b.to}`} px`;
  const changed = (items) => items.slice(0, LIST).map((b) => `${px(b)} (${esc(RULES[b.rule].title.toLowerCase())})`).join(', ') + (items.length > LIST ? `, and ${items.length - LIST} more` : '');
  const upright = pairs.filter((p) => p.after.height > p.after.width);
  const sideways = pairs.filter((p) => p.after.height <= p.after.width);
  const other = page !== title(url);
  const html = `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;width:max-content;min-width:900px;max-width:1560px;padding:44px;background:#f3f4f6;color:#111827;font:15px/1.4 system-ui,sans-serif}
    header{display:flex;justify-content:space-between;align-items:flex-end;gap:32px;margin-bottom:26px}h1{margin:0;font-size:34px;line-height:1.15;overflow-wrap:anywhere}header p{margin:6px 0 0;font-size:18px;color:#4b5563;overflow-wrap:anywhere}
    .score{flex:none;font-size:44px;font-weight:700;line-height:1;text-align:right}.score small{display:block;margin-top:8px;font-size:16px;font-weight:400;color:#4b5563}
    .lists{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:30px;width:0;min-width:100%}.list{padding:16px 18px;background:#fff;border-radius:12px;border-top:5px solid}.list h2{margin:0;font-size:20px}.list p{margin:6px 0 0;color:#4b5563}.list ul{margin:8px 0 0;padding-left:18px}.list li{margin-top:5px;overflow-wrap:anywhere}.list i{font-style:normal;color:#4b5563}
    .list.ok{border-color:#16a34a}.list.error{border-color:#e11d48}.list.warning{border-color:#d97706}
    section{display:flex;flex-wrap:wrap;gap:30px 26px;margin-bottom:34px}figure{margin:0}figcaption{margin-bottom:8px;font-size:14px}figcaption b,figcaption span{display:block}span{color:#4b5563}
    .pair{display:flex;gap:10px}.pair b,.pair span{display:block;font-size:13px}.pair b{margin-top:6px}.shot{overflow:hidden;border-radius:10px;background:#fff;border:3px solid #16a34a}.shot img{display:block;width:100%;height:100%}
    .warning .shot{border-color:#d97706}.error .shot{border-color:#e11d48}.pair .ok span{color:#15803d}.pair .warning span{color:#b45309}.pair .error span{color:#be123c}
    .widths{margin:0 0 30px;width:0;min-width:100%;overflow-wrap:anywhere}footer{color:#4b5563;font-size:14px}
    </style><body><header><div><h1>${esc(title(url))}</h1><p>${other ? `Before: ${esc(page)}. After: ${esc(title(url))}.` : 'Before and after'}</p></div>
    <div class="score">${good.before} → ${good.after}<small>of ${count(pairs.length, 'screen')} without errors</small></div></header>
    <div class="lists">${list('ok', 'fixed', fixed, 'Nothing is gone yet.')}${list(added.some((p) => p.level === 'error') ? 'error' : added.length ? 'warning' : 'ok', 'new', added, 'Nothing new broke.')}${list(left.some((p) => p.level === 'error') ? 'error' : left.length ? 'warning' : 'ok', 'still there', left, 'Nothing is left.')}</div>
    ${widths ? `<div class="widths"><b>Widths</b> ${widths.fixed.length ? `Fixed: ${changed(widths.fixed)}. ` : ''}${widths.added.length ? `New: ${changed(widths.added)}.` : ''}${widths.fixed.length || widths.added.length ? '' : 'No change.'}</div>` : ''}
    ${upright.length ? `<section>${upright.map(pair).join('')}</section>` : ''}${sideways.length ? `<section>${sideways.map(pair).join('')}</section>` : ''}
    <footer>Checked with every-phone in ${engine}. A box marks the main problem on each screen.${skipped ? ` ${count(skipped, 'screen')} not compared, because the page was not checked on ${skipped === 1 ? 'it' : 'them'} both times.` : ''}</footer>`;
  return drawSheet(browser, html);
}
