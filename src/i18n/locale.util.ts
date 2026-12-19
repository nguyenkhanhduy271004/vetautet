import type { Request } from 'express';
import { DEFAULT_LOCALE, isLocale, type Locale } from './i18n.constants.js';

/**
 * Picks the response language: ?lang= > X-Lang header > Accept-Language (first supported tag,
 * honouring q-values) > default (vi).
 */
export function resolveLocale(req: Pick<Request, 'headers' | 'query'> | undefined): Locale {
  if (!req) return DEFAULT_LOCALE;
  const query = req.query?.lang;
  if (isLocale(query)) return query;
  const header = req.headers?.['x-lang'];
  if (isLocale(header)) return header;

  const accept = req.headers?.['accept-language'];
  if (typeof accept === 'string' && accept) {
    const ranked = accept
      .split(',')
      .map((part) => {
        const [tag, ...params] = part.trim().split(';');
        const q = params.find((p) => p.trim().startsWith('q='));
        return { lang: tag.trim().toLowerCase().split('-')[0], q: q ? Number(q.trim().slice(2)) || 0 : 1 };
      })
      .sort((a, b) => b.q - a.q);
    const hit = ranked.find((r) => isLocale(r.lang));
    if (hit) return hit.lang as Locale;
  }
  return DEFAULT_LOCALE;
}
