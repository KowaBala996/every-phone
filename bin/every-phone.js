#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { check, RULES, WIDTHS } from '../src/index.js';
import { parseScreens, SCREENS, TABLETS } from '../src/screens.js';

const HELP = `every-phone: check a web page on ${SCREENS.length} phone screens

  npx every-phone <address or html file> [options]

  --out <file>       where to save the picture (default: every-phone.png)
  --no-picture       do not save a picture
  --screens <list>   only these sizes, for example 320x568,667x375
  --tablets          also check ${TABLETS.length} tablet screens
  --widths           also find every width from ${WIDTHS.from} to ${WIDTHS.to} px at which the page breaks
  --no-menus         do not open menus
  --json             print the result as JSON
  --help, --version

Exit code: 0 no errors, 1 errors found, 2 the page could not be checked.`;

function fail(message) { console.error(message); process.exit(2); }

let args;
try {
  args = parseArgs({ allowPositionals: true, options: {
    out: { type: 'string', default: 'every-phone.png' }, 'no-picture': { type: 'boolean' }, screens: { type: 'string' },
    'no-menus': { type: 'boolean' }, tablets: { type: 'boolean' }, widths: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } } });
} catch (error) { fail(`${error.message}\n\n${HELP}`); }
const { values: options, positionals } = args;
if (options.version) { console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version); process.exit(0); }
if (options.help) { console.log(HELP); process.exit(0); }
if (positionals.length !== 1) fail(HELP);

function toUrl(text) {
  if (/^(https?|file):\/\//i.test(text)) return text;
  if (existsSync(text)) return pathToFileURL(path.resolve(text)).href;
  return `${/^(localhost|127\.|\[::1\]|\d+\.\d+\.\d+\.\d+)/.test(text) ? 'http' : 'https'}://${text}`;
}

try {
  const url = toUrl(positionals[0]);
  const screens = [...(options.screens ? parseScreens(options.screens) : SCREENS), ...(options.tablets ? TABLETS : [])];
  if (!options.json) console.log(`Checking ${url} on ${count(screens.length, 'screen')}${options.widths ? ` and every width from ${WIDTHS.from} to ${WIDTHS.to} px` : ''}…\n`);
  const report = await check(url, { screens, menus: !options['no-menus'], widths: options.widths });
  const failed = report.screens.filter((s) => s.error);
  const { picture, ...data } = report;
  if (failed.length === screens.length) fail(`The page could not be checked: ${failed[0].error}`);
  if (!options['no-picture']) { data.picture = path.resolve(options.out); writeFileSync(data.picture, picture); }

  // "problems" already names the screens, so the findings of each screen are left out of the JSON.
  data.screens = data.screens.map(({ findings, ...screen }) => ({ ...screen, findings: findings.length }));
  if (options.json) console.log(JSON.stringify(data, null, 2));
  else print(data, failed, screens.length);
  process.exitCode = failed.length ? 2 : data.problems.some((p) => p.level === 'error') || data.widths?.length ? 1 : 0;
} catch (error) { fail(error.message); }

function print({ problems, widths, picture }, failed, total) {
  // One block per rule: a page with 60 small links should not print 60 blocks.
  for (const rule of new Set(problems.map((p) => p.rule))) {
    const list = problems.filter((p) => p.rule === rule);
    console.log(`${list[0].level === 'error' ? '✗' : '!'} ${list[0].title}`);
    for (const p of list.slice(0, 4)) console.log(`    ${p.detail}${p.menu ? `, when "${p.menu}" is open` : ''}${p.selector ? `  ${p.selector}` : ''}\n      on ${p.screens.length === total ? 'every screen' : p.screens.join(', ')}`);
    if (list.length > 4) console.log(`    and ${list.length - 4} more (use --json to see all)`);
    console.log(`    Fix: ${list[0].fix}\n`);
  }
  if (widths?.length) {
    console.log('↔ Widths at which the page breaks');
    for (const w of widths) console.log(`    ${w.from === w.to ? `${w.from} px` : `${w.from} to ${w.to} px`}  ${RULES[w.rule].title}${w.selector ? `  ${w.selector}` : ''}`);
    console.log('');
  } else if (widths) console.log(`✓ Nothing breaks at any width from ${WIDTHS.from} to ${WIDTHS.to} px\n`);
  for (const s of failed) console.log(`? ${s.name} (${s.width}x${s.height}) could not be checked: ${s.error}`);
  const errors = problems.filter((p) => p.level === 'error').length;
  if (problems.length || !widths?.length) console.log(problems.length ? `${count(errors, "error")}, ${count(problems.length - errors, "warning")}` : '✓ No problems found');
  if (picture) console.log(`Picture: ${picture}`);
}

function count(n, word) { return `${n} ${word}${n === 1 ? "" : "s"}`; }
