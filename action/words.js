// The result as text for GitHub. The words of the checked page go into it, so they are always shown as code:
// that way they cannot become a link, a picture, a mention or a part of the layout.
import { cssFor } from '../src/group.js';
import { title } from '../src/text.js';

const LIMIT = 60000; // GitHub refuses a comment of more than 65,536 characters
const SHOWN = 4;
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function code(text) {
  const plain = String(text).replace(/\s+/g, ' ').trim();
  if (!plain) return '';
  const ticks = '`'.repeat(Math.max(0, ...(plain.match(/`+/g) ?? []).map((run) => run.length)) + 1);
  return ticks.length > 1 ? `${ticks} ${plain} ${ticks}` : `\`${plain}\``;
}

export const markOf = (name) => `<!-- every-phone: ${name.replace(/[^\p{L}\p{N}._-]/gu, '')} -->`;

export function words({ name, url, code: exit, data, message }, { picture, report, commit } = {}) {
  const lines = [markOf(name)];
  if (!data) return [...lines, '### ✗ every-phone could not check the page', '', code(message)].join('\n');
  const { problems, screens, widths, comparison } = data;
  const [errors, warnings] = ['error', 'warning'].map((level) => problems.filter((p) => p.level === level));
  const failed = screens.filter((s) => s.error);
  const bad = new Set([...errors.flatMap((p) => p.screens), ...failed.map((s) => `${s.width}x${s.height}`)]);

  lines.push(`### ${exit ? '✗' : '✓'} every-phone: ${screens.length - bad.size} of ${count(screens.length, 'screen')} without errors`, '');
  const link = (word, address) => /^https:\/\/[^\s()<>]+$/.test(address ?? '') && `**[${word}](${address})**`;
  lines.push([code(title(url)), `${count(errors.length, 'error')}, ${count(warnings.length, 'warning')}`, link('Picture', picture), link('Report', report)].filter(Boolean).join(' · '), '');
  if (comparison) lines.push(`Since before: ${comparison.fixed.length} fixed, ${comparison.new.length} new, ${comparison.left.length} still there.`, '');

  lines.push(...rules(errors, screens.length));
  if (widths?.length) lines.push('**Widths at which the page breaks**', ...widths.slice(0, 10).map((w) => `- ${w.from === w.to ? w.from : `${w.from} to ${w.to}`} px ${code(w.selector ?? '')}`), '');
  if (failed.length) lines.push('**Screens that could not be checked**', ...failed.slice(0, 10).map((s) => `- ${s.name} (${s.width}x${s.height}): ${code(s.error)}`), '');
  if (warnings.length) lines.push(`<details><summary>${count(warnings.length, 'warning')}</summary>`, '', ...rules(warnings, screens.length), '</details>', '');
  const end = `<sub>Checked${commit ? ` at ${String(commit).replace(/[^0-9a-f]/g, '').slice(0, 7)}` : ''} with [every-phone](https://github.com/KowaBala996/every-phone)</sub>`;
  const text = lines.join('\n');
  return `${text.length > LIMIT ? `${text.slice(0, text.lastIndexOf('\n', LIMIT))}\n\nThe rest is in the report.\n` : text}\n${end}`;
}

function rules(problems, total) {
  return [...new Set(problems.map((p) => p.rule))].flatMap((rule) => {
    const list = problems.filter((p) => p.rule === rule);
    return [
      `**${list[0].title}**`,
      ...list.slice(0, SHOWN).map((p) => `- ${[code(p.detail), p.menu && `when ${code(p.menu)} is open`, code(p.selector)].filter(Boolean).join(' ')} on ${p.screens.length === total ? 'every screen' : p.screens.join(', ')}`),
      ...(list.length > SHOWN ? [`- and ${list.length - SHOWN} more`] : []),
      '', `Fix: ${list[0].fix.replace(/</g, '&lt;')}`, '',
      ...block(cssFor(list)),
    ];
  });
}

/** The CSS as a block of code. The fence is longer than any row of backticks inside it. */
function block(css) {
  if (!css) return [];
  const fence = '`'.repeat(Math.max(3, ...(css.match(/`+/g) ?? []).map((run) => run.length + 1)));
  return ['This CSS put it right when it was tried on the page:', '', `${fence}css`, css, fence, ''];
}

/** One line in the log that GitHub shows next to the job. */
export function notice(level, text) {
  return `::${level} title=every-phone::${String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`;
}
