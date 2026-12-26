import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';

/** Starts the Chrome or Edge that is already on the computer, and downloads nothing. "webkit" is the engine of Safari, which has to be installed once. */
export async function openBrowser(engine = 'chrome', { headless = true } = {}) {
  if (engine === 'webkit') return openWebkit();
  const tries = process.env.CHROME_PATH
    ? [{ executablePath: process.env.CHROME_PATH }]
    : [{ channel: 'chrome' }, { channel: 'msedge' }, {}];
  let last;
  for (const options of tries) {
    try { return await chromium.launch({ headless, ...options }); } catch (error) { last = error; }
  }
  throw new Error(`Chrome or Edge could not be started. Install one, or set CHROME_PATH to it.\n${String(last?.message).split('\n')[0]}`);
}

async function openWebkit() {
  try { return await webkit.launch({ headless: true }); } catch (error) {
    const message = String(error.message);
    if (/Executable doesn't exist/i.test(message)) throw new Error('WebKit is not installed yet. Install it once with: npx every-phone --install-webkit');
    if (/missing dependencies|missing libraries/i.test(message)) throw new Error('WebKit needs some system libraries that are missing. Install them with: sudo npx playwright-core install-deps webkit');
    throw new Error(`WebKit could not be started.\n${message.split('\n')[0]}`);
  }
}

/**
 * Downloads the WebKit that belongs to our version of Playwright, because another version would not start. Returns the exit code.
 * Without SKIP_BROWSER_GC Playwright also deletes older browsers it finds, which may belong to another project.
 */
export function installWebkit() {
  const cli = path.join(path.dirname(createRequire(import.meta.url).resolve('playwright-core/package.json')), 'cli.js');
  return spawnSync(process.execPath, [cli, 'install', 'webkit'], { stdio: 'inherit', env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: '1' } }).status ?? 1;
}

export const ENGINES = { chrome: 'Chrome', webkit: 'WebKit' };
