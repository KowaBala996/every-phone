import { watch } from 'node:fs';
import path from 'node:path';

const SKIP = /(^|[\\/])(node_modules|\.git|\.next|\.nuxt|\.angular|\.svelte-kit|\.cache|coverage)([\\/]|$)/;

/** Calls run() once, and again each time a file in the folder changes. Changes made while it runs start one more run. */
export function watchFolder(folder, run, { ignore = [], quiet = 300 } = {}) {
  const own = new Set(ignore.map((file) => path.resolve(file)));
  let timer;
  let busy = false;
  let again = false;
  const go = async (changed) => {
    if (busy) { again = true; return; }
    busy = true;
    try { await run(changed); } finally {
      busy = false;
      if (again) { again = false; go(null); }
    }
  };
  const watcher = watch(folder, { recursive: true }, (_, name) => {
    if (!name || SKIP.test(name) || own.has(path.resolve(folder, name))) return;
    clearTimeout(timer);
    timer = setTimeout(go, quiet, name);
  });
  go(null);
  return () => { clearTimeout(timer); watcher.close(); };
}

const id = (p) => `${p.rule}|${p.selector}|${p.menu ?? ''}|${p.detail.replace(/[\d.]+/g, '#')}`;

/** What is gone and what is new since the last check. */
export function compare(before, after) {
  const [a, b] = [new Set(before.map(id)), new Set(after.map(id))];
  return { fixed: before.filter((p) => !b.has(id(p))), added: after.filter((p) => !a.has(id(p))) };
}
