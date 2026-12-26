import { photograph } from './phone.js';
import { telling } from './report.js';
import { RULES } from './rules.js';
import { count, sayPage } from './say.js';
import { esc, title } from './text.js';
import { WIDTHS } from './widths.js';

const STYLE = `    *{box-sizing:border-box}body{margin:0;width:max-content;min-width:760px;max-width:1500px;padding:44px;background:#f3f4f6;color:#111827;font:15px/1.4 system-ui,sans-serif}
    header{display:flex;justify-content:space-between;align-items:flex-end;gap:32px;margin-bottom:28px}h1{margin:0;font-size:34px;line-height:1.15;overflow-wrap:anywhere}
    header p{margin:6px 0 0;font-size:18px;color:#4b5563}.score{flex:none;font-size:44px;font-weight:700;line-height:1;text-align:right}.score small{display:block;margin-top:8px;font-size:16px;font-weight:400;color:#4b5563}
    section{display:flex;flex-wrap:wrap;gap:28px 24px;align-items:flex-start;margin-bottom:32px}figure{margin:0}
    .shot{overflow:hidden;border-radius:12px;background:#fff;border:3px solid #16a34a}.shot img{display:block;width:100%;height:100%}
    .warn .shot{border-color:#d97706}.bad .shot{border-color:#e11d48}figcaption{margin-top:9px;font-size:14px}figcaption b{display:block}.ok b{color:#15803d}.warn b{color:#b45309}.bad b{color:#be123c}
    figcaption span{color:#4b5563}ul{margin:4px 0 0;padding-left:16px}h2{margin:0 0 14px;font-size:20px}.widths{margin-bottom:32px;max-width:1100px}.widths div{margin-bottom:12px}.widths b{color:#be123c}.widths i{display:block;position:relative;height:14px;margin-top:5px;border-radius:7px;background:#bbf7d0}.widths i u{position:absolute;top:0;bottom:0;min-width:4px;border-radius:7px;background:#e11d48}.widths p{display:flex;justify-content:space-between;margin:0;color:#4b5563;font-size:14px}footer{color:#4b5563;font-size:14px}`;

/** Lays every screen out on one sheet and photographs it. */
export async function drawPicture(browser, { url, results, problems, breaks, engine = 'Chrome' }) {
  const errors = problems.filter((p) => p.level === 'error').length;
  const warnings = problems.length - errors;
  const card = (s) => {
    const rules = Object.keys(RULES).filter((r) => s.findings.some((f) => f.rule === r)); // most serious first
    const bad = s.error || rules.some((r) => RULES[r].level === 'error');
    const state = bad ? 'bad' : rules.length ? 'warn' : 'ok';
    const lines = s.error ? [s.error] : rules.map((r) => RULES[r].title);
    return `<figure class="${state}" style="width:${Math.round(Math.max(s.width * 0.42, 190))}px">
      <div class="shot" style="width:${Math.round(s.width * 0.42)}px;height:${Math.round(s.height * 0.42)}px">${s.shot ? `<img src="data:image/jpeg;base64,${s.shot.toString('base64')}">` : ''}</div>
      <figcaption><b>${bad ? '✗' : rules.length ? '!' : '✓'} ${esc(s.name)}</b><span>${s.width} × ${s.height}</span>
      <ul>${lines.slice(0, 3).map((l) => `<li>${esc(l)}</li>`).join('')}${lines.length > 3 ? `<li>and ${lines.length - 3} more</li>` : ''}</ul></figcaption></figure>`;
  };
  const good = results.filter((s) => !s.error && !s.findings.some((f) => RULES[f.rule].level === 'error')).length;
  const upright = results.filter((s) => s.height > s.width);
  const sideways = results.filter((s) => s.height <= s.width);
  const html = `<!doctype html><meta charset="utf-8"><style>${STYLE}</style><body><header><div><h1>${esc(title(url))}</h1><p>${errors} ${errors === 1 ? 'error' : 'errors'}, ${warnings} ${warnings === 1 ? 'warning' : 'warnings'}${breaks?.length ? ', breaks at some widths' : ''}</p></div>
    <div class="score">${good} / ${results.length}<small>screens without errors</small></div></header>
    ${upright.length ? `<section>${upright.map(card).join('')}</section>` : ''}${sideways.length ? `<section>${sideways.map(card).join('')}</section>` : ''}
    ${breaks ? widthsPart(breaks) : ''}
    <footer>Checked with every-phone in ${engine}. A box marks the main problem on each screen.</footer>`;
  return drawSheet(browser, html);
}

// Chrome cannot take a picture taller than this many pixels: the rest comes out empty or repeated.
const TALLEST = 16000;

/** Photographs a page of our own, as wide and as tall as it is. A very tall one is drawn less sharp, so that all of it fits. */
export async function drawSheet(browser, html, sharp = 1.5) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: sharp, javaScriptEnabled: false });
  let height;
  try {
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    ({ height } = await page.locator('body').boundingBox());
    if (height * sharp <= TALLEST) return await photograph(page.locator('body'), { type: 'png' });
  } finally {
    await context.close();
  }
  return drawSheet(browser, html, Math.floor((TALLEST / height) * 100) / 100);
}

/** One bar for each problem: green is the whole range of widths, red is where the page breaks. */
function widthsPart(breaks) {
  const at = (w) => (((w - WIDTHS.from) / (WIDTHS.to - WIDTHS.from)) * 100).toFixed(2);
  const px = (b) => (b.from === b.to ? `${b.from} px` : `${b.from} to ${b.to} px`);
  const rows = breaks.slice(0, 8).map((b) => `<div><b>${px(b)}</b> ${esc(RULES[b.rule].title)}<i><u style="left:${at(b.from)}%;width:${(at(b.to) - at(b.from)).toFixed(2)}%"></u></i></div>`).join('');
  return `<div class="widths"><h2>${breaks.length ? 'Widths at which the page breaks' : 'Nothing breaks at any width'}</h2>${rows || '<div><i></i></div>'}${breaks.length > 8 ? `<div>and ${breaks.length - 8} more</div>` : ''}<p><span>${WIDTHS.from} px</span><span>${WIDTHS.to} px</span></p></div>`;
}

/** One sheet for many pages: each page on the screen where it looks worst. */
export async function drawPages(browser, { url, pages, problems, engine = 'Chrome' }) {
  const card = (p) => {
    const [s] = p.run ? telling(p.run.results, 1) : [];
    const state = p.error || p.widths?.length || p.problems.some((q) => q.level === 'error') ? 'bad' : p.problems.length ? 'warn' : 'ok';
    const scale = s ? Math.min(0.5, 230 / s.width) : 0;
    const lines = [...new Set(p.problems.map((q) => q.title))];
    return `<figure class="${state}" style="width:236px">
      ${s?.shot ? `<div class="shot" style="width:${Math.round(s.width * scale)}px;height:${Math.round(s.height * scale)}px"><img src="data:image/jpeg;base64,${s.shot.toString('base64')}"></div>` : ''}
      <figcaption><b>${{ bad: '✗', warn: '!', ok: '✓' }[state]} ${esc(p.name)}</b><span>${esc(sayPage(p))}${s && !p.error ? `<br>${esc(s.name)}, ${s.width} × ${s.height}` : ''}</span>
      <ul>${lines.slice(0, 3).map((l) => `<li>${esc(l)}</li>`).join('')}${lines.length > 3 ? `<li>and ${lines.length - 3} more</li>` : ''}</ul></figcaption></figure>`;
  };
  const errors = problems.filter((p) => p.level === 'error').length;
  const good = pages.filter((p) => !p.error && !p.problems.some((q) => q.level === 'error')).length;
  return drawSheet(browser, `<!doctype html><meta charset="utf-8"><style>${STYLE}figure{overflow-wrap:anywhere}</style><body><header><div><h1>${esc(title(url))}</h1><p>${count(errors, 'error')}, ${count(problems.length - errors, 'warning')} on ${count(pages.length, 'page')}</p></div>
    <div class="score">${good} / ${pages.length}<small>pages without errors</small></div></header>
    <section>${pages.map(card).join('')}</section>
    <footer>Checked with every-phone in ${engine}. Each page is shown on the screen where it looks worst, and a box marks the main problem.</footer>`);
}
