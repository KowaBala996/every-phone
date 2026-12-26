// Small sentences about pages that the terminal, the report and GitHub share.
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "on every page", or the names of the first ones. */
export function onPages(names, total, most = 4, on = 'on') {
  if (names.length === total && total > 1) return `${on} every page`;
  return `${on} ${names.slice(0, most).join(', ')}${names.length > most ? ` and ${count(names.length - most, 'more page')}` : ''}`;
}

/** A menu that did not open was not checked, and that must not look like "no problems". */
export function sayUnopened({ kind, name, screens, pages }, total, all, quote = (name) => `"${name}"`, page = (name) => name) {
  return `${name === kind ? `A ${kind}` : `The ${kind} ${quote(name)}`} did not open (${pages ? `${onPages(pages.map(page), all)}, ` : ''}on ${screens.length === total ? 'every screen' : screens.join(', ')}), so what is in it was not checked`;
}

/** What was found on one page, in a few words. */
export function sayPage({ error, problems, landed, widths }) {
  if (error) return `could not be checked: ${error}`;
  const errors = problems.filter((p) => p.level === 'error').length;
  const found = [errors && count(errors, 'error'), problems.length - errors && count(problems.length - errors, 'warning'), widths?.length && 'breaks at some widths'].filter(Boolean).join(', ');
  return `${found || 'no problems'}${landed ? `. It opened ${landed.url} instead${landed.asks ? ', which asks for a password' : ''}` : ''}`;
}
