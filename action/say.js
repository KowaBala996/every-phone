// Second half of the GitHub Action: the summary of the run, the comment if it was asked for, and whether the step fails.
import { appendFileSync, readFileSync } from 'node:fs';
import { count, markOf, notice, words } from './words.js';

const { EVERY_PHONE_RESULT, EVERY_PHONE_PICTURE, EVERY_PHONE_REPORT, EVERY_PHONE_COMMENT, EVERY_PHONE_TOKEN, GITHUB_STEP_SUMMARY, GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GITHUB_API_URL = 'https://api.github.com' } = process.env;
const result = JSON.parse(readFileSync(EVERY_PHONE_RESULT, 'utf8'));
const pull = GITHUB_EVENT_PATH ? JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8')).pull_request : null;
const text = words(result, { picture: EVERY_PHONE_PICTURE, report: EVERY_PHONE_REPORT, commit: pull?.head?.sha ?? process.env.GITHUB_SHA });

if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${text}\n`);
if (!result.data) console.log(notice('error', result.message));
else {
  const seen = new Set();
  for (const p of result.data.problems) {
    if (p.level !== 'error' || seen.has(p.rule)) continue;
    seen.add(p.rule);
    const more = result.data.problems.filter((q) => q.rule === p.rule).length - 1;
    console.log(notice('error', `${p.title}: ${p.detail}${more ? ` and ${more} more` : ''}. Fix: ${p.fix}`));
  }
  for (const s of (result.data.screens ?? []).filter((s) => s.error)) console.log(notice('error', `${s.name} could not be checked: ${s.error}`));
  for (const p of (result.data.pages ?? []).filter((p) => p.error)) console.log(notice('error', `${p.name} could not be checked: ${p.error}`));
  if (result.data.widths?.length) console.log(notice('error', `The page breaks at some widths, for example ${result.data.widths[0].from} px`));
  const errors = result.data.problems.filter((p) => p.level === 'error').length;
  console.log(`${count(errors, 'error')}, ${count(result.data.problems.length - errors, 'warning')}. The summary of this run has the details${EVERY_PHONE_PICTURE ? ', and the picture is here: ' : '.'}${EVERY_PHONE_PICTURE ?? ''}`);
}
if (EVERY_PHONE_COMMENT === 'true') {
  // A comment that cannot be written must not hide the result.
  try { await comment(); } catch (error) { console.log(notice('warning', `The comment could not be written: ${error.message}`)); }
}
process.exitCode = result.code ? 1 : 0;

/** Writes one comment, and changes that same comment the next time. */
async function comment() {
  if (!pull?.number) { console.log('No comment: this run is not for a pull request.'); return; }
  const api = async (method, path, body) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/issues/${path}`, {
      method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000),
      headers: { authorization: `Bearer ${EVERY_PHONE_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'every-phone' },
    });
    if (response.status === 403 || response.status === 404) throw new Error('the job needs "permissions: pull-requests: write". A pull request from a fork never gets it; the summary of the run has the same text.');
    if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
    return response.json();
  };
  const mark = markOf(result.name);
  let old = null;
  for (let page = 1; page <= 10 && !old; page++) {
    const list = await api('GET', `${pull.number}/comments?per_page=100&page=${page}`);
    // Only a comment written by an app: a person may have copied the text of one.
    old = list.find((c) => c.user?.type === 'Bot' && c.body?.startsWith(mark));
    if (list.length < 100) break;
  }
  await (old ? api('PATCH', `comments/${old.id}`, { body: text }) : api('POST', `${pull.number}/comments`, { body: text }));
}
