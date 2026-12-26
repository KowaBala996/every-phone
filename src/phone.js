export const isWebkit = (browser) => browser.browserType().name() === 'webkit';

/** Some sites send a different page to phones, so the browser has to say that it is one. A tablet does not say "Mobile", and an iPad says it is a Mac. */
function agent(browser, tablet) {
  const version = browser.version();
  if (isWebkit(browser)) {
    const [device, mobile] = tablet ? ['Macintosh; Intel Mac OS X 10_15_7', 'Safari/605.1.15'] : ['iPhone; CPU iPhone OS 18_7 like Mac OS X', 'Mobile/15E148 Safari/604.1'];
    return `Mozilla/5.0 (${device}) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version.split('.').slice(0, 2).join('.')} ${mobile}`;
  }
  return `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version.split('.')[0]}.0.0.0 ${tablet ? '' : 'Mobile '}Safari/537.36`;
}

/** Opens the page in a browser window that behaves like a phone (or a tablet) of this size. `session` is what logIn() returned. */
export async function openPhone(browser, url, { width, height, tablet = false }, timeout, session) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block', userAgent: agent(browser, tablet), ...(session && { storageState: session.state }) });
  try {
    if (session && Object.keys(session.storage).length) await context.addInitScript((all) => { for (const [key, value] of Object.entries(all[window.location.origin] ?? {})) if (window.sessionStorage.getItem(key) === null) window.sessionStorage.setItem(key, value); }, session.storage);
    const page = await context.newPage();
    page.on('dialog', (dialog) => dialog.dismiss().catch(() => {}));
    const response = await page.goto(url, { waitUntil: 'load', timeout });
    if (response && response.status() >= 400) throw new Error(`the page answered ${response.status()}`);
    await settle(page);
    return { context, page };
  } catch (error) {
    await context.close();
    throw error;
  }
}

/** Chrome on a busy computer now and then says it cannot take a picture. A moment later it can. */
export async function photograph(target, options, tries = 3) {
  for (let n = 1; ; n++) {
    try { return await target.screenshot(options); } catch (error) {
      if (n === tries) throw error;
      await new Promise((done) => { setTimeout(done, 400 * n); });
    }
  }
}

/** Taps a menu button. One that is covered or never stands still is given up quickly, but one that is only slow gets the time it needs. */
export async function tap(handle, quick = 1500) {
  try { await handle.click({ trial: true, timeout: quick }); } catch (error) {
    const free = await handle.evaluate(async (el) => {
      const from = el.getBoundingClientRect();
      const hit = document.elementFromPoint(from.left + from.width / 2, from.top + from.height / 2);
      if (!hit || !el.contains(hit) || el.disabled) return false;
      await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 50))); });
      const to = el.getBoundingClientRect();
      return from.left === to.left && from.top === to.top && from.width === to.width;
    });
    if (!free) throw error;
  }
  await handle.click({ timeout: 15000 });
}

/** Waits for late content, but never for long: some pages load things for ever. */
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready.then(() => true)).catch(() => {});
}
