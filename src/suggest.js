// This function is sent to the page and runs there, after inspect(), so it must not use anything outside itself.
/**
 * Looks for CSS that puts a finding right, and tries it on the page itself. Returned are what worked, [{ i, selector, css }], and what there was no time for, [{ i, late: true }].
 * The page is left as it was. Nothing is suggested when the right answer depends on what the page is meant to say or look like.
 */
export function suggest({ W, H, items, phase, bar = 0 }) {
  const root = document.documentElement;
  const refs = window.__everyPhone ?? [];
  const out = [];
  if (!document.adoptedStyleSheets) return out;
  const style = (el) => getComputedStyle(el);
  // A rule is for every element of this kind. So the id of one post or product (it has a number, or others of its kind
  // beside it have one too) is left out, and the path goes on until something says where on the page it is.
  const own = (p) => p.id && !/\d/.test(p.id) && ![...(p.parentElement?.children ?? [])].some((q) => q !== p && q.id && q.tagName === p.tagName && q.className === p.className);
  const path = (el) => {
    const parts = [];
    let sure = false;
    for (let p = el; p && p !== root && !(sure && parts.length >= 4); p = p.parentElement) {
      if (own(p)) { parts.unshift(`#${CSS.escape(p.id)}`); break; }
      const names = [...p.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('');
      if (names || p === document.body) sure = true;
      parts.unshift(p.tagName.toLowerCase() + names);
    }
    return parts.join(' > ');
  };
  const box = (el) => el.getBoundingClientRect();
  const above = (el) => { const list = []; for (let p = el; p && p !== document.body && p !== root; p = p.parentElement) list.push(p); return list; };
  const go = (y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  const px = (value) => Math.round(parseFloat(value) || 0);
  const scrolls = (el) => /auto|scroll/.test(style(el).overflowX);
  const holds = (el) => scrolls(el) || el.scrollWidth <= el.clientWidth + 1; // its content fits, or scrolls inside it
  const CONTROLS = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]')];
  const touching = (el) => {
    const a = box(el);
    return new Set(CONTROLS.filter((other) => {
      if (other === el || el.contains(other) || other.contains(el)) return false;
      const b = box(other);
      return b.width > 1 && b.height > 1 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    }));
  };

  const until = performance.now() + (phase === 'menu' ? 800 : 1500);
  const startY = window.scrollY;
  const sheets = [...document.adoptedStyleSheets];
  const trial = new CSSStyleSheet();
  const still = new CSSStyleSheet();
  still.replaceSync('*,*::before,*::after{transition:none!important}'); // so that a change shows at once
  document.adoptedStyleSheets = [...sheets, still, trial];
  const known = new Map();
  /** Tries one rule, exactly as it will be shown. The page must not get wider by it. */
  const attempt = (el, css, works) => {
    const selector = el === document.body ? 'body' : path(el);
    const wide = Math.max(root.scrollWidth, root.clientWidth);
    try {
      trial.replaceSync(`${selector} { ${css} }`);
      return works() && root.scrollWidth <= wide + 1 ? { selector, css } : null;
    } finally {
      trial.replaceSync('');
      if (phase !== 'menu' && window.scrollY !== startY) go(startY);
    }
  };
  const first = (tries) => { for (const [el, css, works] of tries) { const good = attempt(el, css, works); if (good) return good; } return null; };

  const FIXES = {
    'input-zoom': (el) => first([[el, 'font-size: 16px;', () => parseFloat(style(el).fontSize) >= 16]]),
    'small-text': (el) => first([[el, 'font-size: 12px;', () => parseFloat(style(el).fontSize) >= 12]]),
    'low-contrast': (el, { color } = {}) => {
      if (!color) return null;
      const want = `rgb(${[1, 3, 5].map((n) => parseInt(color.slice(n, n + 2), 16)).join(', ')})`;
      return first([[el, `color: ${color};`, () => style(el).color === want && (style(el).webkitTextFillColor || want) === want]]);
    },
    'tap-small': (el) => {
      const field = el.matches('input,select,textarea') && !el.matches('[type=submit],[type=button],[type=reset]');
      const r = box(el);
      const [w, h] = [r.width < 44, r.height < 44];
      if (el.matches('[type=checkbox],[type=radio]') || (field && w)) return null; // a label, or a wider form, is the answer there
      const before = touching(el);
      const works = () => { const now = box(el); return now.width >= 43.5 && now.height >= 43.5 && [...touching(el)].every((other) => before.has(other)); };
      const least = [w && 'min-width: 44px;', h && 'min-height: 44px;'].filter(Boolean).join(' ');
      if (field || el.matches('button,input')) return first([[el, least, works]]);
      // Padding keeps the words of a link in the middle.
      const s = style(el);
      const boxes = /flex|grid/.test(s.display);
      const high = `padding-block: ${[s.paddingTop, s.paddingBottom].map((p) => `${px(p) + Math.ceil((44 - r.height) / 2)}px`).join(' ')};`.replace(/ (\S+) \1;/, ' $1;');
      const wide = `min-width: 44px; ${boxes ? 'justify-content' : 'text-align'}: center;`;
      const padding = [s.display === 'inline' && 'display: inline-block;', h && high, w && wide].filter(Boolean).join(' ');
      return first([[el, padding, works], ...(boxes ? [[el, least, works]] : [])]);
    },
    'sideways-scroll': (el) => {
      if (!el) return null;
      const old = box(el).width;
      const whole = (more = () => true) => () => {
        const r = box(el);
        const inside = above(el.parentElement).some(scrolls);
        // Squeezed to nothing is not fixed, and neither is a row that still hangs out of its box.
        return root.scrollWidth <= root.clientWidth + 1 && (inside || r.right <= root.clientWidth + 1) && r.width >= Math.min(old, 120) - 1 && (inside || !el.parentElement || holds(el.parentElement)) && more();
      };
      const s = style(el);
      const tries = [];
      const table = el.closest('table');
      if (table) {
        const holder = table.parentElement;
        if (holder.children.length === 1 && holder !== document.body) tries.push([holder, 'overflow-x: auto;', whole()]);
        return first(tries);
      }
      if (el.matches('img,video,canvas')) tries.push([el, 'max-width: 100%; height: auto;', whole()]);
      if (el.matches('pre')) tries.push([el, 'max-width: 100%; overflow-x: auto;', whole()]);
      const sized = s.boxSizing === 'content-box' && px(s.paddingLeft) + px(s.paddingRight) + px(s.borderLeftWidth) > 0 ? 'box-sizing: border-box; ' : '';
      const fits = whole(() => holds(el) || el.matches('img,video,canvas,iframe,svg'));
      if (/absolute|fixed/.test(s.position)) tries.push([el, `${sized}max-width: calc(100vw - ${Math.max(0, px(box(el).left)) + 16}px);`, fits]);
      else tries.push([el, `${sized}max-width: 100%;`, fits]);
      tries.push([el, 'overflow-wrap: anywhere;', fits], [el, 'min-width: 0;', fits]);
      for (const p of above(el).slice(0, 4)) {
        const q = style(p);
        if (/flex/.test(q.display) && /^row/.test(q.flexDirection) && q.flexWrap === 'nowrap') tries.push([p, 'flex-wrap: wrap;', whole(() => holds(p))]);
        const columns = q.gridTemplateColumns.split(' ');
        if (/grid/.test(q.display) && columns.length > 1 && columns.every((c) => /^\d+px$/.test(c))) tries.push([p, `grid-template-columns: repeat(auto-fit, minmax(min(100%, ${columns[0]}), 1fr));`, whole(() => holds(p))]);
      }
      return first(tries);
    },
    'cut-off': (el) => {
      const old = box(el).width;
      const works = () => { const r = box(el); return r.right <= W + 1 && r.left >= -1 && r.width >= Math.min(old, 120) - 1; };
      const list = above(el);
      return first([
        ...list.filter((p) => /flex/.test(style(p).display) && /^row/.test(style(p).flexDirection) && style(p).flexWrap === 'nowrap').slice(0, 2).map((p) => [p, 'flex-wrap: wrap;', works]),
        ...list.filter((p) => box(p).right > W + 1).reverse().slice(0, 3).map((p) => [p, 'max-width: 100%;', works]),
      ]);
    },
    covered: (el, { by } = {}) => {
      const over = refs[by];
      if (!over || phase === 'menu') return null;
      const r = box(over);
      const free = (y) => () => { go(y()); const b = box(el); const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!hit && el.contains(hit); };
      // On a page that runs under the notch and the home bar, the bar grows with them, so the room for it must too.
      const cover = /viewport-fit\s*=\s*cover/i.test(document.querySelector('meta[name=viewport]')?.content ?? '');
      const room = (side, size) => {
        const all = `${px(style(document.body)[side === 'top' ? 'paddingTop' : 'paddingBottom']) + Math.ceil(size)}px`;
        return `padding-${side}: ${cover ? `calc(${all} + env(safe-area-inset-${side}))` : all};`;
      };
      if (r.top > H / 2) return first([[document.body, room('bottom', H - r.top), free(() => root.scrollHeight)]]);
      return r.bottom < H / 2 ? first([[document.body, room('top', r.bottom), free(() => 0)]]) : null;
    },
    unreachable: (el) => {
      const tries = [];
      for (const p of above(el).reverse()) {
        const r = box(p);
        if (p === el || (r.bottom <= H + 1 && r.top >= -1)) continue;
        const taken = Math.max(0, Math.round(r.top)) + (r.top < 0 && r.bottom < H ? Math.round(H - r.bottom) : 0);
        const css = `max-height: ${taken ? `calc(100dvh - ${taken}px)` : '100dvh'}; overflow-y: auto;`;
        const works = () => {
          const start = p.scrollTop;
          p.scrollTop += box(el).top - box(p).top - 8;
          const [b, c] = [box(p), box(el)];
          p.scrollTop = start;
          return b.top >= -1 && b.bottom <= H + 1 && c.top >= b.top - 1 && c.bottom <= b.bottom + 1 && c.height > 0;
        };
        tries.push([p, css, works], [p, `box-sizing: border-box; ${css}`, works]);
      }
      return first(tries.slice(0, 6));
    },
    'home-bar': (el) => {
      const holder = above(el).filter((p) => style(p).position === 'fixed').pop();
      if (!holder) return null;
      const s = style(holder);
      const r = box(holder);
      const clear = () => { const [b, c] = [box(holder), box(el)]; return c.bottom <= H - bar + 1 && c.top >= b.top - 1 && b.left >= -1 && b.right <= W + 1; };
      const plus = (value) => (px(value) ? `calc(${px(value)}px + env(safe-area-inset-bottom))` : 'env(safe-area-inset-bottom)');
      if (r.bottom < H - 1 || holder === el) return first([[holder, `bottom: ${plus(s.bottom)};`, clear]]);
      return first([[holder, `padding-bottom: ${plus(s.paddingBottom)};`, clear], [holder, `box-sizing: content-box; padding-bottom: ${plus(s.paddingBottom)};`, clear]]);
    },
  };
  FIXES['tap-tiny'] = FIXES['tap-small'];

  try {
    for (const { i, rule, ref, hint } of items) {
      const el = refs[ref];
      if (!FIXES[rule] || !el?.isConnected) continue;
      const key = `${rule}|${path(el)}|${hint?.color ?? ''}|${Math.round(box(el).width)}x${Math.round(box(el).height)}`;
      if (!known.has(key)) {
        if (performance.now() > until) { out.push({ i, late: true }); continue; }
        known.set(key, FIXES[rule](el, hint));
      }
      const good = known.get(key);
      if (good) out.push({ i, ...good });
    }
  } finally {
    trial.replaceSync('');
    void root.offsetWidth; // the page is back as it was before its transitions work again, so nothing slides
    document.adoptedStyleSheets = sheets;
    if (phase !== 'menu') go(startY);
  }
  return out;
}
