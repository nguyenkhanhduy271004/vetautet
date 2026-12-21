import { createHash } from 'node:crypto';

/** Lowercase, no Vietnamese diacritics ("Đổi vé" -> "doi ve"), single spaces: for matching and keys. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Entities are merged across chunks and sources by this key, so "Vé điện tử" and "vé điện tử" are one node. */
export function entityKey(name: string): string {
  return normalize(name);
}

export function slugify(text: string): string {
  return normalize(text).replace(/ /g, '-');
}

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function tokens(text: string): string[] {
  const normalized = normalize(text);
  return normalized ? normalized.split(' ') : [];
}
