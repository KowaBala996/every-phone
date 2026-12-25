/** Some sites send a different page to phones, so the browser has to say that it is one. A tablet does not say "Mobile". */
const agent = (browser, tablet) => `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version().split('.')[0]}.0.0.0 ${tablet ? '' : 'Mobile '}Safari/537.36`;

/** Opens the page in a browser window that behaves like a phone (or a tablet) of this size. */
export async function openPhone(browser, url, { width, height, tablet = false }, timeout) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block', userAgent: agent(browser, tablet) });
  try {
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

/** Waits for late content, but never for long: some pages load things for ever. */
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready.then(() => true)).catch(() => {});
}
