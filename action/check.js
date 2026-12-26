// First half of the GitHub Action: waits for the page, checks it, and leaves the result in a file for say.js.
// It never fails because of what it finds, so that the picture is still kept.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toUrl } from '../src/address.js';
import { title } from '../src/text.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const { EVERY_PHONE_URL = '', EVERY_PHONE_PAGES = '', EVERY_PHONE_OPTIONS = '', EVERY_PHONE_WAIT = '60', EVERY_PHONE_NAME = '' } = process.env;
const OURS = ['--out', '--no-picture', '--report', '--json', '--watch', '--install-webkit', '--login', '--help', '--version'];

const dir = mkdtempSync(path.join(process.env.RUNNER_TEMP || tmpdir(), 'every-phone-'));
const result = { name: 'every-phone', url: EVERY_PHONE_URL.trim(), code: 2, data: null, message: '' };
const outputs = {};

try {
  if (!result.url) throw new Error('Give the action a page to check, for example:  with: { url: http://localhost:3000 }');
  const url = toUrl(result.url);
  result.name = nameOf(EVERY_PHONE_NAME, url);
  const options = EVERY_PHONE_OPTIONS.split(/\s+/).filter(Boolean);
  const wrong = options.find((o) => OURS.includes(o.split('=')[0]));
  if (wrong) throw new Error(`Leave ${wrong} out of the options: the action takes care of it.`);

  if (options.includes('--webkit')) installWebkit();
  await answers(url, EVERY_PHONE_WAIT);

  const [picture, report] = ['png', 'html'].map((kind) => path.join(dir, `${result.name}.${kind}`));
  console.log(`Checking ${title(url)}`);
  const run = spawnSync(process.execPath, [path.join(root, 'bin/every-phone.js'), '--json', '--out', picture, '--report', report, ...options, '--', result.url, ...EVERY_PHONE_PAGES.split(/\s+/).filter(Boolean)], { encoding: 'utf8', maxBuffer: 1e9 });
  if (run.error) throw run.error;
  if (!run.stdout.trim()) throw new Error(run.stderr.trim().split('\n')[0] || 'every-phone stopped without a result.');
  result.data = JSON.parse(run.stdout);
  result.code = run.status;
  outputs.errors = result.data.problems.filter((p) => p.level === 'error').length;
  outputs.warnings = result.data.problems.length - outputs.errors;
  outputs.name = result.name;
  if (existsSync(picture)) outputs.picture = picture;
  if (existsSync(report)) outputs.report = report;
} catch (error) { result.message = error.message; }

outputs.result = path.join(dir, 'result.json');
writeFileSync(outputs.result, JSON.stringify(result));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`).join(''));

/** The same page keeps its name when only the host changes, as it does with a preview address for each commit. */
function nameOf(given, url) {
  const page = given || new URL(url).pathname.replace(/\.html?$/i, '').split('/').filter(Boolean).slice(url.startsWith('file:') ? -1 : 0).join('-');
  let plain = page;
  try { plain = decodeURI(page); } catch { /* a stray % in the address */ }
  const clean = plain.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60);
  return given && clean ? clean : ['every-phone', clean].filter(Boolean).join('-');
}

/** A server that was started a moment ago needs time. Any answer will do; every-phone itself says what is wrong with it. */
async function answers(url, seconds) {
  const limit = Number(seconds);
  if (!Number.isFinite(limit) || limit < 0) throw new Error(`"wait" must be a number of seconds, not "${seconds}".`);
  if (!/^https?:/i.test(url)) return;
  const end = Date.now() + limit * 1000;
  for (let first = true; ; first = false) {
    try { await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) }); return; } catch {
      if (Date.now() >= end) throw new Error(`Nothing answered at ${title(url)} within ${limit} seconds. Start your server in a step before this one, for example:  run: npm start &`);
      if (first) console.log(`Waiting for ${title(url)}`);
      await new Promise((done) => { setTimeout(done, 1000); });
    }
  }
}

function installWebkit() {
  const run = (...args) => { if (spawnSync(process.execPath, args.map((a, i) => (i ? a : path.join(root, a))), { stdio: 'inherit' }).status) throw new Error('WebKit could not be installed. Look at the log above.'); };
  run('bin/every-phone.js', '--install-webkit');
  if (process.platform === 'linux') run('node_modules/playwright-core/cli.js', 'install-deps', 'webkit');
}
