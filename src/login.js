import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openBrowser } from './browser.js';

/**
 * Opens a window in which a person logs in, and returns what the site keeps in the browser after that: { state, storage }.
 * The password goes only into the page. `done` is a promise that ends the waiting; closing the window ends it too.
 */
export async function logIn(url, { done, browser: shared } = {}) {
  const browser = shared ?? await openBrowser('chrome', { headless: false });
  let session = null;
  const keep = async (context) => {
    const state = await context.storageState({ indexedDB: true }).catch(() => context.storageState());
    const storage = {};
    for (const page of context.pages()) {
      const own = await page.evaluate(() => [window.location.origin, { ...window.sessionStorage }]).catch(() => null);
      if (own && Object.keys(own[1]).length) storage[own[0]] = own[1];
    }
    session = { state, storage };
  };
  try {
    const context = await browser.newContext({ viewport: null });
    const page = await context.newPage();
    let open = true;
    const closed = new Promise((end) => {
      const gone = () => { if (!context.pages().length || !browser.isConnected()) { open = false; end(); } };
      browser.on('disconnected', gone);
      context.on('page', (p) => p.on('close', gone));
      page.on('close', gone);
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    // After the window is closed it may be too late to ask, so it is asked all the time.
    const watching = (async () => {
      while (open) {
        await keep(context).catch(() => {});
        await Promise.race([closed, new Promise((next) => { setTimeout(next, 700); })]);
      }
    })();
    await Promise.race([closed, ...(done ? [done] : [])]);
    if (open) await keep(context).catch(() => {});
    open = false;
    await watching;
    if (!session) throw new Error('The window was closed before anything could be kept.');
    return session;
  } finally { if (shared) await Promise.all(shared.contexts().map((c) => c.close().catch(() => {}))); else await browser.close().catch(() => {}); }
}

/** Keeps the login in a file that only this user can read. Returns a warning when git would take the file along. */
export function writeSession(file, session) {
  writeFileSync(file, JSON.stringify({ everyPhoneSession: 1, ...session }), { mode: 0o600 });
  try { chmodSync(file, 0o600); } catch { /* Windows has no such rights; there the folder of the user protects it */ }
  const git = spawnSync('git', ['check-ignore', '-q', path.resolve(file)], { cwd: path.dirname(path.resolve(file)) });
  return git.status === 1 ? `${file} is inside a git repository and not ignored. Add it to .gitignore now.` : null;
}

export function readSession(file) {
  if (!existsSync(file)) throw new Error(`There is no ${file}. Make it with: --login --session ${file}`);
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); } catch { /* said below */ }
  if (data?.everyPhoneSession !== 1 || !Array.isArray(data.state?.cookies) || !Array.isArray(data.state?.origins)) throw new Error(`${file} is not a login kept by every-phone. Make one with: --login --session ${file}`);
  return { state: data.state, storage: data.storage && typeof data.storage === 'object' ? data.storage : {} };
}
