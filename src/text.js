export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** A file on the computer shows only its name, so a shared picture does not give away folders. */
export function title(url) {
  if (url.startsWith('file:')) return decodeURIComponent(url.split('/').pop());
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}
