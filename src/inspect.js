// This function is sent to the page and runs there, so it must not use anything outside itself.
// phase: "page" looks at everything; "before" notes what is showing just before a menu opens; "menu" looks only at
// what the open menu brought; "width" looks only at what a change of width can break.
export async function inspect({ W, H, phase }) {
  const found = [];
  const root = document.documentElement;
  const refs = (window.__everyPhone ??= []);
  const CONTROLS = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem]';

  const style = (el) => getComputedStyle(el);
  const up = (el, test) => { for (let p = el; p && p !== root; p = p.parentElement) if (test(p)) return p; return null; };
  const words = (text) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const label = (el) => words(el.innerText) || words(el.getAttribute('aria-label')) || words(el.labels?.[0]?.innerText) || words(el.getAttribute('placeholder') || el.title || el.querySelector?.('img')?.alt) || words(el.getAttribute('href')) || words(el.name) || el.tagName.toLowerCase();
  const path = (el) => {
    const parts = [];
    for (let p = el; p && p !== root && parts.length < 4; p = p.parentElement) {
      if (p.id) { parts.unshift(`#${CSS.escape(p.id)}`); break; }
      const cls = [...p.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('');
      parts.unshift(p.tagName.toLowerCase() + cls);
    }
    return parts.join(' > ');
  };
  const add = (rule, el, detail) => {
    refs.push(el);
    found.push({ rule, detail, selector: el ? path(el) : '', ref: refs.length - 1 });
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1 || el.closest('[aria-hidden=true],[inert]')) return false;
    if (r.right <= 0 || r.bottom + window.scrollY <= 0) return false; // parked off the page, like most "skip to content" links
    if (up(el.parentElement, (p) => style(p).overflow !== 'visible' && p.offsetWidth <= 1 && p.offsetHeight <= 1)) return false;
    return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : style(el).visibility !== 'hidden';
  };
  const pinned = (el) => up(el, (p) => style(p).position === 'fixed' || style(p).position === 'sticky');
  const fixed = (el) => up(el, (p) => style(p).position === 'fixed');
  const scrollerY = (el) => up(el.parentElement, (p) => p !== document.body && /auto|scroll/.test(style(p).overflowY) && p.scrollHeight > p.clientHeight + 1);
  const scrollerX = (el) => up(el.parentElement, (p) => p !== document.body && /auto|scroll/.test(style(p).overflowX) && p.scrollWidth > p.clientWidth + 1);

  // The page's own overflow comes from html, or from body when html leaves it alone.
  const pageOverflow = (axis) => {
    const own = style(root)[axis];
    return own !== 'visible' || !document.body ? own : style(document.body)[axis];
  };
  const locked = /hidden|clip/.test(pageOverflow('overflowY'));
  const hidesX = /hidden|clip/.test(pageOverflow('overflowX'));
  const go = (y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  const startY = window.scrollY;

  if (phase === 'before') {
    // Adverts and other late content belong to the page, not to the menu that opens next.
    window.__everyPhoneSeen ??= new Set();
    for (const el of document.querySelectorAll(CONTROLS)) if (visible(el)) window.__everyPhoneSeen.add(el);
    return found;
  }

  // --- Viewport tag ---
  const viewport = document.querySelector('meta[name=viewport]')?.content ?? '';
  if (phase === 'page' && (/user-scalable\s*=\s*(no|0)/i.test(viewport) || /maximum-scale\s*=\s*1(\.0+)?\s*(,|$)/i.test(viewport))) add('zoom-blocked', null, `content="${viewport}"`);
  if (!/width\s*=\s*device-width/i.test(viewport)) {
    // The phone lays the page out for a desktop and shrinks it, so no measurement below would mean anything.
    if (phase === 'page') add('no-viewport', null, viewport ? `content="${viewport}"` : 'the tag is missing');
    return found;
  }

  // --- The page is wider than the screen ---
  const extra = root.scrollWidth - root.clientWidth;
  const wide = extra > 1 && !hidesX;
  if (wide) {
    const edge = root.clientWidth + 1;
    const culprit = [...document.body.querySelectorAll('*')].find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.right > edge && r.left < W * 3 && !scrollerX(el) && !fixed(el);
    });
    add('sideways-scroll', culprit ?? null, `${extra}px wider than the screen`);
  }

  const shown = [...document.querySelectorAll(CONTROLS)].filter(visible);
  // An open menu often stops the page behind it from scrolling, which is fine. Only what the menu itself brought is checked.
  if (phase === 'page') window.__everyPhoneSeen = new Set(shown);
  const controls = phase !== 'menu' ? shown : shown.filter((el) => !window.__everyPhoneSeen?.has(el));

  // --- Controls hidden past the right edge ---
  // A slider also keeps its other slides past the edge, so a control only counts when the page itself, or a box
  // that holds most of the page, does the cutting.
  if (!wide) {
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      if (r.right - W < r.width * 0.4 || r.left > W * 3 || scrollerX(el)) continue;
      const moved = up(el, (p) => /absolute|fixed/.test(style(p).position) || style(p).transform !== 'none' || style(p).translate !== 'none');
      if (moved && phase !== 'menu') continue;
      const cutter = up(el.parentElement, (p) => p !== document.body && /hidden|clip|auto|scroll/.test(style(p).overflowX));
      if (cutter && !cutter.querySelector('main,h1') && !cutter.matches('main')) continue;
      add('cut-off', el, `"${label(el)}"`);
    }
  }

  // --- Bars that stay on the screen, and which of them lies over a control ---
  const bars = [...document.querySelectorAll('body *')].filter((el) => {
    if (!/fixed|sticky/.test(style(el).position) || !visible(el)) return false;
    const r = el.getBoundingClientRect();
    return r.width * r.height < W * H * 0.6; // a dialog over the whole page is meant to cover it
  });
  // undefined: the middle of the control is off the screen. null: nothing covers it.
  const barOver = (el) => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const mid = r.top + r.height / 2;
    if (x < 0 || x > W || mid < 0 || mid > H) return undefined;
    const hit = document.elementFromPoint(x, mid);
    if (!hit || el.contains(hit) || hit.contains(el)) return null;
    return bars.find((b) => b.contains(hit) && !b.contains(el)) ?? null;
  };

  if (phase === 'width') { checkText(); return found; }

  // --- Controls below the last point the page can scroll to ---
  if (!locked) go(root.scrollHeight);
  // Some menus follow their button, a moment after the page has moved.
  if (phase === 'menu') await new Promise((done) => { setTimeout(done, 200); });
  for (const el of controls) {
    const r = el.getBoundingClientRect();
    if (r.top < H - 4 || r.right <= 0 || r.left >= W || scrollerY(el)) continue;
    const holder = pinned(el);
    if (!holder && !(locked && phase === 'menu')) continue;
    if (holder && holder.getBoundingClientRect().top >= H - 20) continue; // a closed drawer waiting below the screen
    add('unreachable', el, `"${label(el)}"`);
  }
  go(startY);

  if (phase === 'menu') {
    // --- Menu items that a fixed bar covers wherever the menu and the page are scrolled ---
    const maxPage = locked ? 0 : Math.max(0, root.scrollHeight - H);
    for (const el of bars.length ? controls.slice(0, 100) : []) {
      const box = scrollerY(el);
      const startBox = box?.scrollTop;
      let bar = null;
      let free = false;
      const centre = startY + el.getBoundingClientRect().top - H / 2;
      for (const y of new Set([startY, 0, maxPage, Math.min(maxPage, Math.max(0, centre))])) {
        go(y);
        const r = el.getBoundingClientRect();
        const middle = box ? box.scrollTop + r.top - box.getBoundingClientRect().top - box.clientHeight / 2 : 0;
        for (const inside of box ? [0, middle, box.scrollHeight] : [0]) {
          box?.scrollTo({ top: inside, behavior: 'instant' });
          const over = barOver(el);
          if (over === null || controls.some((other) => over?.contains(other))) free = true; // the menu itself is not such a bar
          else if (over) bar = over;
        }
        if (free) break;
      }
      box?.scrollTo({ top: startBox, behavior: 'instant' });
      if (bar && !free) add('covered', el, `"${label(el)}" is under "${label(bar)}"`);
    }
    go(startY);
    return found;
  }

  // --- Controls that a fixed bar covers wherever the page is scrolled ---
  const maxY = locked ? 0 : Math.max(0, root.scrollHeight - H);
  if (bars.length) {
    go(0);
    // Only controls near the top or the bottom of the page can be stuck; the others can be scrolled clear.
    const near = controls.map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => r.width >= 8 && r.height >= 8 && !pinned(el) && !scrollerY(el) && (r.top < H || r.bottom > maxY))
      .slice(0, 400);
    for (const { el, r: at } of near) {
      let bar = null;
      for (const y of new Set([0, maxY, Math.min(maxY, Math.max(0, at.top - H / 2))])) {
        go(y);
        const over = barOver(el);
        if (over === undefined) continue;
        bar = over;
        if (!bar) break;
      }
      if (bar) add('covered', el, `"${label(el)}" is under "${label(bar)}"`);
    }
    go(startY);
  }

  // --- Size of controls ---
  const boxes = controls.map((el) => { const r = el.getBoundingClientRect(); return { el, l: r.left, r: r.right, t: r.top + window.scrollY, b: r.bottom + window.scrollY }; });
  const crowded = (el) => {
    const me = boxes.find((b) => b.el === el);
    const x = (me.l + me.r) / 2;
    const y = (me.t + me.b) / 2;
    return boxes.some((b) => {
      if (b.el === el || b.el.contains(el) || el.contains(b.el)) return false;
      const flat = b.r - b.l < 24 || b.b - b.t < 24;
      if (flat && Math.hypot((b.l + b.r) / 2 - x, (b.t + b.b) / 2 - y) < 24) return true;
      return Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b)) < 12;
    });
  };
  const SKIP = 'input[type=range],input[type=color],input[type=file]';
  for (const el of controls) {
    if (el.matches(SKIP)) continue;
    let r = el.getBoundingClientRect();
    if (r.width >= 44 && r.height >= 44) continue;
    if (el.matches('a,[role=link]') && /^inline$/.test(style(el).display) && !el.querySelector('img,svg')) {
      const around = words(el.parentElement?.innerText);
      if (around.length > words(el.innerText).length + 3 || up(el, (p) => /^(P|SUP|SUB)$/.test(p.tagName))) continue; // a link inside a sentence
    }
    // Measure what a finger can hit, which may be larger than the box: labels, padding on ::after and so on.
    if (r.bottom < 0 || r.top > H) { go(window.scrollY + r.top - H / 2); r = el.getBoundingClientRect(); }
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const mine = (x, y) => {
      const hit = document.elementFromPoint(x, y);
      return !!hit && (el.contains(hit) || [...(el.labels ?? [])].some((l) => l.contains(hit)));
    };
    const reach = (dx, dy) => { let n = 0; while (n < 22 && mine(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; };
    let w = r.width;
    let h = r.height;
    if (mine(cx, cy)) {
      w = Math.max(w, reach(-1, 0) + reach(1, 0) + 1);
      h = Math.max(h, reach(0, -1) + reach(0, 1) + 1);
    }
    w = Math.round(w);
    h = Math.round(h);
    if (w >= 44 && h >= 44) continue;
    // Like WCAG 2.5.8: a flat control (a line of text) is only an error when a neighbour is close enough to be hit instead.
    const tiny = (w < 24 && h < 24) || ((w < 24 || h < 24) && crowded(el));
    add(tiny ? 'tap-tiny' : 'tap-small', el, `"${label(el)}" is ${w} × ${h}`);
  }
  go(startY);

  // --- Fields that make an iPhone zoom ---
  const NO_KEYBOARD = 'input[type=checkbox],input[type=radio],input[type=range],input[type=color],input[type=file],input[type=submit],input[type=button],input[type=reset],input[type=image]';
  for (const el of controls) {
    if (!el.matches('input,select,textarea') || el.matches(NO_KEYBOARD)) continue;
    const size = parseFloat(style(el).fontSize);
    if (size < 16) add('input-zoom', el, `"${label(el)}" uses ${size}px text`);
  }

  checkText();
  return found;

  // --- Text: too small, or printed over other text ---
  function checkText() {
    const pieces = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const small = new Set();
    for (let node = walker.nextNode(); node && pieces.length < 1500; node = walker.nextNode()) {
      const text = node.data.trim();
      const el = node.parentElement;
      if (text.length < 3 || !el || el.closest('script,style,noscript,svg,sup,sub,select,textarea') || !visible(el)) continue;
      const size = parseFloat(style(el).fontSize);
      if (phase === 'page' && size < 12 && text.length > 3 && !small.has(el)) { small.add(el); add('small-text', el, `"${words(text)}" is ${Math.round(size * 10) / 10}px`); }
      if (up(el, (p) => /absolute|fixed|sticky/.test(style(p).position) || style(p).overflow !== 'visible' || style(p).transform !== 'none' || +style(p).opacity < 0.5)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 8 && r.height > 6 && r.left < W && r.right > 0) pieces.push({ r, el, text });
    }
    pieces.sort((a, b) => a.r.top - b.r.top);
    const seen = new Set();
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length && pieces[j].r.top < pieces[i].r.bottom; j++) {
        const a = pieces[i];
        const b = pieces[j];
        if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el) || seen.has(a.el)) continue;
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 8 && y > Math.min(a.r.height, b.r.height) * 0.6) { seen.add(a.el); add('text-overlap', a.el, `"${words(a.text)}" and "${words(b.text)}"`); }
      }
    }
  }
}

/** Runs in the page after the browser has been told about the notch and the home bar. */
export function inspectHomeBar({ H, bar }) {
  if (!/viewport-fit\s*=\s*cover/i.test(document.querySelector('meta[name=viewport]')?.content ?? '')) return [];
  const refs = (window.__everyPhone ??= []);
  const found = [];
  for (const el of document.querySelectorAll('a[href],button,input:not([type=hidden]),select')) {
    let holder = null;
    for (let p = el; p && p !== document.documentElement; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') holder = p;
    const r = el.getBoundingClientRect();
    if (!holder || r.width <= 1 || r.height <= 1 || r.top >= H || r.bottom > H + 1 || r.bottom <= H - bar + 4) continue;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    refs.push(el);
    found.push({ rule: 'home-bar', detail: `"${(el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40)}"`, selector: '', ref: refs.length - 1 });
  }
  return found;
}

/** Draws a box round one finding (red for an error, orange for a warning), so the picture shows where it is. */
export function mark({ ref, W, H, level }) {
  const el = window.__everyPhone?.[ref];
  if (!el) return;
  let r = el.getBoundingClientRect();
  if (r.bottom < 0 || r.top > H) { window.scrollTo({ top: window.scrollY + r.top - H / 2, left: 0, behavior: 'instant' }); r = el.getBoundingClientRect(); }
  const box = document.createElement('div');
  const left = Math.min(Math.max(r.left - 4, 2), W - 14);
  const top = Math.min(Math.max(r.top - 4, 2), H - 14);
  const right = Math.min(Math.max(r.right + 4, left + 12), W - 2);
  const bottom = Math.min(Math.max(r.bottom + 4, top + 12), H - 2);
  box.id = '__every-phone-mark';
  box.style.cssText = `all:initial;position:fixed;box-sizing:border-box;z-index:2147483647;pointer-events:none;border:4px solid ${level === 'error' ? '#e11d48' : '#d97706'};border-radius:6px;box-shadow:0 0 0 2px #fff;left:${left}px;top:${top}px;width:${right - left}px;height:${bottom - top}px`;
  document.body.append(box);
}
