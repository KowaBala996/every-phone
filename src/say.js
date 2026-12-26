// Small sentences about pages that the terminal, the report and GitHub share.
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "on every page", or the names of the first ones. */
export function onPages(names, total, most = 4, on = 'on') {
  if (names.length === total && total > 1) return `${on} every page`;
  return `${on} ${names.slice(0, most).join(', ')}${names.length > most ? ` and ${count(names.length - most, 'more page')}` : ''}`;
}

/** What was found on one page, in a few words. */
export function sayPage({ error, problems, landed, widths }) {
  if (error) return `could not be checked: ${error}`;
  const errors = problems.filter((p) => p.level === 'error').length;
  const found = [errors && count(errors, 'error'), problems.length - errors && count(problems.length - errors, 'warning'), widths?.length && 'breaks at some widths'].filter(Boolean).join(', ');
  return `${found || 'no problems'}${landed ? `. It opened ${landed.url} instead${landed.asks ? ', which asks for a password' : ''}` : ''}`;
}
