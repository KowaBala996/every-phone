import { chromium } from 'playwright-core';

/** Starts the Chrome or Edge that is already on the computer. Nothing is downloaded. */
export async function openBrowser() {
  const tries = process.env.CHROME_PATH
    ? [{ executablePath: process.env.CHROME_PATH }]
    : [{ channel: 'chrome' }, { channel: 'msedge' }, {}];
  let last;
  for (const options of tries) {
    try { return await chromium.launch({ headless: true, ...options }); } catch (error) { last = error; }
  }
  throw new Error(`Chrome or Edge could not be started. Install one, or set CHROME_PATH to it.\n${String(last?.message).split('\n')[0]}`);
}
