import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** What someone types (an address, or a file) as a full address. */
export function toUrl(text) {
  if (/^(https?|file):\/\//i.test(text)) return text;
  if (existsSync(text)) return pathToFileURL(path.resolve(text)).href;
  return `${/^(localhost|127\.|\[::1\]|\d+\.\d+\.\d+\.\d+)/.test(text) ? 'http' : 'https'}://${text}`;
}
