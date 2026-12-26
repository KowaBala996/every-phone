#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { toUrl } from '../src/address.js';
import { installWebkit, openBrowser } from '../src/browser.js';
import { compare } from '../src/compare.js';
import { spread } from '../src/comparison.js';
import { findPages } from '../src/discover.js';
import { cssFor } from '../src/group.js';
import { check, pack, RULES, WIDTHS } from '../src/index.js';
import { logIn, readSession, writeSession } from '../src/login.js';
import { checkPages, nameOf, pathOf, summarize, toPages } from '../src/pages.js';
import { packPages, unpackPages } from '../src/saved.js';
import { count, onPages, sayPage, sayUnopened } from '../src/say.js';
import { chooseScreens, DEVICES, GROUPS, SCREENS, screensOf, TABLETS } from '../src/screens.js';
import { watchFolder } from '../src/watch.js';

const MOST = 20;
const HELP = `every-phone: check a web page on ${SCREENS.length} phone screens

  npx every-phone <address or html file> [more pages] [options]

  npx every-phone https://example.com /shop /contact
  npx every-phone https://example.com --all-pages

  --out <file>       where to save the picture (default: every-phone.png)
  --no-picture       do not save a picture
  --report <file>    also save an HTML report, for example report.html
  --screens <list>   only these sizes, for example 320x568,667x375
  --tablets          also check ${TABLETS.length} tablet screens
  --apple, --samsung, --google, --android, --foldables
                     only these phones, upright and sideways; --android is every Android phone (${screensOf('android').length} screens)
  --all-devices      all ${DEVICES.length} sizes, upright and sideways (${DEVICES.length * 2} screens): slow, for a last check
  --webkit           use WebKit, the engine of Safari, instead of Chrome, on the sizes of iPhones and iPads
  --install-webkit   download WebKit once (60 to 110 MB)
  --widths           also find every width from ${WIDTHS.from} to ${WIDTHS.to} px at which the page breaks
  --no-menus         do not open menus, tabs and dialogs
  --save <file>      also save this check, to compare with later, for example before.json
  --before <file>    say what is fixed and what is new since a saved check, and show both in the picture;
                     an address works too, for example your live site
  --all-pages        follow the links of the site, and check one page of each kind
  --max-pages <n>    how many pages --all-pages checks at most (default: ${MOST})
  --login            open a window to log in first, for pages that need it
  --session <file>   with --login: keep the login in this file; without: use it. Keep it as secret as a password
  --watch            check again each time a file in this folder changes
  --json             print the result as JSON
  --help, --version

Exit code: 0 no errors, 1 errors found, 2 the page could not be checked.`;

function fail(message) { console.error(message); process.exit(2); }

let args;
try {
  args = parseArgs({ allowPositionals: true, options: {
    out: { type: 'string', default: 'every-phone.png' }, 'no-picture': { type: 'boolean' }, screens: { type: 'string' },
    'no-menus': { type: 'boolean' }, ...Object.fromEntries(Object.keys(GROUPS).map((group) => [group, { type: 'boolean' }])), webkit: { type: 'boolean' }, 'install-webkit': { type: 'boolean' }, widths: { type: 'boolean' }, json: { type: 'boolean' }, report: { type: 'string' }, save: { type: 'string' }, before: { type: 'string' }, watch: { type: 'boolean' }, 'all-pages': { type: 'boolean' }, 'max-pages': { type: 'string' }, login: { type: 'boolean' }, session: { type: 'string' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } } });
} catch (error) { fail(`${error.message}\n\n${HELP}`); }
const { values: options, positionals } = args;
if (options.version) { console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version); process.exit(0); }
if (options.help) { console.log(HELP); process.exit(0); }
if (options['install-webkit'] && !positionals.length) process.exit(installWebkit());
if (!positionals.length) fail(HELP);
const many = positionals.length > 1 || options['all-pages'];
const most = Number(options['max-pages'] ?? MOST);
if (!Number.isInteger(most) || most < 1) fail(`--max-pages must be a whole number, not "${options['max-pages']}".`);
if (options['max-pages'] && !options['all-pages']) fail('--max-pages goes together with --all-pages.');
if (options.watch && many) fail('--watch checks one page.');
const engine = options.webkit ? 'webkit' : 'chrome';

if (options.watch && options.json) fail('--watch and --json do not go together.');
if (options.watch && (options.save || options.before)) fail('--watch does not go together with --save or --before. It already says what is fixed and what is new.');
const files = [!options['no-picture'] && options.out, options.report].filter(Boolean);

let session;
try {
  const urls = toPages(positionals);
  const [url] = urls;
  const screens = chooseScreens(options);
  if (options.login) session = await askLogin(url);
  else if (options.session) session = readSession(options.session);
  const on = `on ${count(screens.length, 'screen')}${options.webkit ? ' in WebKit' : ''}${options.widths ? ` and every width from ${WIDTHS.from} to ${WIDTHS.to} px` : ''}`;
  if (many) process.exitCode = await checkMany(urls, screens, on);
  else {
    const before = options.before && await (await readBefore(options.before, screens))(url);
    say(`Checking ${url} ${on}…\n`);
    if (options.watch) await keepChecking(url, screens);
    else {
      const { data, failed } = await once(url, screens, { before });
      if (options.json) console.log(JSON.stringify(data, null, 2));
      else print(data, failed, screens.length);
      process.exitCode = failed.length ? 2 : data.problems.some((p) => p.level === 'error') || data.widths?.length ? 1 : 0;
    }
  }
} catch (error) { fail(error.message); }

/** With --json only the result goes to the output. */
function say(text) { if (!options.json) console.log(text); }

/** A window in which the visitor logs in. every-phone never sees the password. */
async function askLogin(url) {
  if (!/^https?:/i.test(url)) throw new Error('--login is for an address, not for a file.');
  const typed = process.stdin.isTTY;
  console.error(`A window opens at ${url}. Log in there${typed ? ', then come back and press Enter' : ', then close the window'}.\nUse a test account: the pictures and the report show what it can see.`);
  let line;
  const done = typed ? new Promise((end) => { line = createInterface({ input: process.stdin }); line.once('line', end); }) : undefined;
  try {
    const kept = await logIn(url, { done });
    const warning = options.session && writeSession(options.session, kept);
    if (options.session) console.error(`The login is kept in ${options.session}. It is as good as your password: do not share it, and delete it when you are done.`);
    if (warning) console.error(warning);
    console.error('');
    return kept;
  } finally { line?.close(); }
}

/** An earlier check, page by page: from a file made with --save, or made now when it is an address or a page. */
async function readBefore(text, screens) {
  if (/\.json$/i.test(text) && !/^https?:/i.test(text)) {
    if (!existsSync(text)) throw new Error(`There is no ${text}. Make it before you change the page, with --save ${text}`);
    const runs = unpackPages(readFileSync(text, 'utf8'), text);
    if (!many && runs.length === 1) return () => runs[0];
    const byPath = new Map(runs.map((run) => [pathOf(run.page), run]));
    return (url) => {
      if (!many && !byPath.has(nameOf(url))) throw new Error(`${text} has no check of ${nameOf(url)}. It has ${[...byPath.keys()].join(', ')}`);
      return byPath.get(nameOf(url)) ?? null;
    };
  }
  const old = toUrl(text);
  if (many && old.startsWith('file:')) throw new Error('With several pages, --before takes an address or a file made with --save.');
  return async (url) => {
    // The same page on the other site.
    const { pathname, search } = new URL(url);
    const address = many ? new URL(pathname + search, old).href : old;
    if (!many) say(`Checking ${address} for the picture before…`);
    const { run } = await check(address, { screens, menus: !options['no-menus'], widths: options.widths, picture: false, engine, session });
    if (run.results.every((s) => s.error)) { if (many) return null; throw new Error(`The page before could not be checked: ${run.results[0].error}`); }
    return run;
  };
}

/** Several pages, one after the other, and one result. Returns the exit code. */
async function checkMany(given, screens, on) {
  const browser = await openBrowser(engine);
  try {
    let urls = given;
    let found = null;
    if (options['all-pages']) {
      say(`Looking for pages at ${given[0]}…`);
      found = await findPages(browser, given[0], { most, session });
      urls = [...new Set([...found.pages, ...given.slice(1)])];
      say(`Found ${count(urls.length, 'page')}${found.like.length ? `. ${count(found.like.length, 'other')} ${found.like.length === 1 ? 'is' : 'are'} built like one of them` : ''}${found.more ? `. ${found.more} more links were not looked at: use --max-pages` : ''}`);
      for (const { url, message } of found.broken.slice(0, 5)) say(`? A link leads to ${nameOf(url)}, which cannot be opened: ${message}`);
    }
    const before = options.before ? await readBefore(options.before, screens) : undefined;
    say(`Checking ${count(urls.length, 'page')} ${on}…\n`);
    const wide = Math.min(40, Math.max(...urls.map((u) => nameOf(u).length)));
    const pages = await checkPages(urls, {
      screens, menus: !options['no-menus'], widths: options.widths, engine, browser, session, before,
      onPage: (p) => say(`${p.error ? '?' : p.problems.some((q) => q.level === 'error') || p.widths?.length ? '✗' : p.problems.length ? '!' : '✓'} ${p.name.padEnd(wide)}  ${sayPage(p)}`),
    });
    if (pages.every((p) => p.error)) throw new Error(`The pages could not be checked: ${pages[0].error}`);
    const all = await summarize(browser, given[0], pages, { picture: !options['no-picture'], report: !!options.report, engine });
    const data = {
      url: given[0], engine, problems: all.problems, ...(all.unopened.length && { unopened: all.unopened }), ...(all.widths && { widths: all.widths }),
      pages: pages.map(({ url, name, landed, error, problems, screens: list, widths }) => ({ url, name, ...(landed && { landed }), ...(error && { error }), problems, screens: list.map(({ findings, ...s }) => ({ ...s, findings: findings.length })), ...(widths && { widths }) })),
      ...(found && { found: { like: found.like, broken: found.broken, more: found.more } }),
    };
    if (all.comparison) {
      const { fixed, added, left, good, compared, unseen, widths, without } = all.comparison;
      data.comparison = { fixed, new: added, left, screens: { compared, goodBefore: good.before, goodAfter: good.after }, ...(without.length && { pagesNotCompared: without }), ...(unseen.length && { notCompared: unseen }), ...(widths && { widths: { fixed: widths.fixed, new: widths.added } }) };
    } else if (options.before) data.comparison = null;
    if (all.picture) { data.picture = path.resolve(options.out); writeFileSync(data.picture, all.picture); }
    if (all.report) { data.report = path.resolve(options.report); writeFileSync(data.report, all.report); }
    if (options.save) { data.saved = path.resolve(options.save); writeFileSync(data.saved, packPages(pages.filter((p) => p.run && !p.error).map((p) => p.run))); }
    if (options.json) console.log(JSON.stringify(data, null, 2));
    else {
      console.log('');
      if (options.before && !all.comparison) console.log('Nothing to compare: none of these pages was checked before.\n');
      const failed = pages.flatMap((p) => (p.error ? [] : p.screens.filter((s) => s.error).map((s) => ({ ...s, name: `${p.name} on ${s.name}` }))));
      print(data, failed, screens.length);
    }
    const errors = all.problems.some((p) => p.level === 'error') || all.widths?.length;
    return pages.some((p) => p.error || p.screens.some((s) => s.error)) ? 2 : errors ? 1 : 0;
  } finally { await browser.close(); }
}

/** Checks the page one time and saves the files that were asked for. */
async function once(url, screens, { browser, before } = {}) {
  const { picture, report, run, ...data } = await check(url, { screens, menus: !options['no-menus'], widths: options.widths, report: !!options.report, picture: !options['no-picture'], before, browser, engine, session });
  const failed = data.screens.filter((s) => s.error);
  if (failed.length === screens.length) throw new Error(`The page could not be checked: ${failed[0].error}`);
  if (!options['no-picture']) { data.picture = path.resolve(options.out); writeFileSync(data.picture, picture); }
  if (options.report) { data.report = path.resolve(options.report); writeFileSync(data.report, report); }
  if (options.save) { data.saved = path.resolve(options.save); writeFileSync(data.saved, pack(run)); }
  if (data.comparison) {
    const { fixed, added, left, good, pairs, widths, unseen } = data.comparison;
    data.comparison = { fixed, new: added, left, screens: { compared: pairs.length, goodBefore: good.before, goodAfter: good.after }, ...(unseen.length && { notCompared: unseen }), ...(widths && { widths: { fixed: widths.fixed, new: widths.added } }) };
  }
  // "problems" already names the screens, so the findings of each screen are left out of the JSON.
  data.screens = data.screens.map(({ findings, ...screen }) => ({ ...screen, findings: findings.length }));
  return { data, failed };
}

async function keepChecking(url, screens) {
  const browser = await openBrowser(engine);
  // For a file, its own folder; for an address, the folder the command was started in.
  const folder = existsSync(positionals[0]) ? path.dirname(path.resolve(positionals[0])) : process.cwd();
  let before = null;
  const stop = watchFolder(folder, async (changed) => {
    const start = Date.now();
    try {
      const { data, failed } = await once(url, screens, { browser });
      if (!before) print(data, failed, screens.length);
      else {
        const { fixed, added } = compare(before, data.problems);
        console.log(`\n${new Date().toLocaleTimeString()}  ${changed ? `${changed} changed` : 'checked again'}, ${((Date.now() - start) / 1000).toFixed(1)} s`);
        for (const p of fixed) console.log(`  ✓ fixed  ${p.title}: ${p.detail}`);
        for (const p of added) console.log(`  ${p.level === 'error' ? '✗' : '!'} new    ${p.title}: ${p.detail}  ${p.selector}\n      on ${p.screens.length === screens.length ? 'every screen' : p.screens.join(', ')}`);
        console.log(`  ${summary(data)}`);
      }
      before = data.problems;
    } catch (error) { console.log(`\n${error.message}`); }
    console.log(`\nWatching ${folder}. Press Ctrl+C to stop.`);
  }, { ignore: files });
  // Playwright answers SIGTERM and SIGHUP by closing Chrome only, so without this a closed terminal would leave the command running.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, async () => { stop(); await browser.close().catch(() => {}); process.exit(0); });
}

function print(data, failed, total) {
  const { problems, widths, picture, report, comparison, saved, pages, landed, unopened = [] } = data;
  if (landed) console.log(`The site opened ${landed.url} instead.${landed.asks ? ` That page asks for a password. ${options.login || options.session ? 'The login may have ended.' : 'Use --login to log in first.'}` : ''}\n`);
  if (pages?.some((p) => p.landed?.asks)) console.log(`Some pages ask for a password. ${options.login || options.session ? 'The login may have ended.' : 'Use --login to log in first.'}\n`);
  // One block per rule: a page with 60 small links should not print 60 blocks.
  for (const rule of new Set(problems.map((p) => p.rule))) {
    const list = problems.filter((p) => p.rule === rule);
    console.log(`${list[0].level === 'error' ? '✗' : '!'} ${list[0].title}`);
    for (const p of list.slice(0, 4)) console.log(`    ${p.detail}${p.menu ? `, when "${p.menu}" is open` : ''}${p.selector ? `  ${p.selector}` : ''}\n      ${pages ? `${onPages(p.pages, pages.length)}, ` : ''}on ${p.screens.length === total ? 'every screen' : p.screens.join(', ')}`);
    if (list.length > 4) console.log(`    and ${list.length - 4} more (use --json to see all)`);
    console.log(`    Fix: ${list[0].fix}`);
    const css = cssFor(list);
    console.log(css ? `    This CSS put it right when it was tried on the page:\n${css.replace(/^/gm, '      ')}\n` : '');
  }
  if (widths?.length) {
    console.log('↔ Widths at which the page breaks');
    for (const w of widths) console.log(`    ${w.page ? `${w.page}  ` : ''}${w.from === w.to ? `${w.from} px` : `${w.from} to ${w.to} px`}  ${RULES[w.rule].title}${w.selector ? `  ${w.selector}` : ''}`);
    console.log('');
  } else if (widths) console.log(`✓ Nothing breaks at any width from ${WIDTHS.from} to ${WIDTHS.to} px\n`);
  for (const u of unopened.slice(0, 5)) console.log(`? ${sayUnopened(u, total, pages?.length)}`);
  if (unopened.length > 5) console.log(`? and ${unopened.length - 5} more did not open (use --json to see all)`);
  for (const s of failed) console.log(`? ${s.name} (${s.width}x${s.height}) could not be checked: ${s.error}`);
  if (comparison) printComparison(comparison);
  console.log(summary(data));
  if (options.webkit) console.log('Not checked in WebKit: the iPhone home bar. A check without --webkit does that.');
  if (saved) console.log(`Saved: ${saved}`);
  if (picture) console.log(`Picture: ${picture}`);
  if (report) console.log(`Report: ${report}`);
}

function printComparison({ fixed, new: added, left, screens, widths, notCompared, pagesNotCompared }) {
  const say = (mark, name, list) => {
    if (!list.length) return;
    console.log(`  ${mark} ${list.length} ${name}`);
    for (const p of list.slice(0, 8)) console.log(`      ${p.title}${p.detail ? `: ${p.detail}` : ''}${p.pages ? ` (${onPages(p.pages, 0)})` : p.screensBefore && spread(p) ? ` (${spread(p)})` : ''}`);
    if (list.length > 8) console.log(`      and ${list.length - 8} more`);
  };
  const px = (list) => list.map((b) => (b.from === b.to ? `${b.from} px` : `${b.from} to ${b.to} px`)).join(', ');
  console.log('Since before');
  say('✓', 'fixed', fixed);
  say(added.some((p) => p.level === 'error') ? '✗' : '!', 'new', added);
  say('·', 'still there', left);
  if (!fixed.length && !added.length && !left.length) console.log('  No problems before, and none now');
  if (notCompared) console.log(`  Not compared, because the saved check is from an older version: ${notCompared.join(', ')}`);
  if (pagesNotCompared) console.log(`  Not checked before: ${pagesNotCompared.join(', ')}`);
  if (widths?.fixed.length) console.log(`  ✓ widths fixed: ${px(widths.fixed)}`);
  if (widths?.new.length) console.log(`  ✗ new widths that break: ${px(widths.new)}`);
  console.log(`  Screens without errors: ${screens.goodBefore} before, ${screens.goodAfter} now, of ${screens.compared} compared\n`);
}

function summary({ problems, widths, pages }) {
  const on = pages ? ` on ${count(pages.length, 'page')}` : '';
  if (!problems.length) return widths?.length ? 'No problems on the screens, but the page breaks at some widths' : `✓ No problems found${on}`;
  const errors = problems.filter((p) => p.level === 'error').length;
  return `${count(errors, 'error')}, ${count(problems.length - errors, 'warning')}${on}`;
}
