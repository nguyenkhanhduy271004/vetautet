import type { Chunk } from './knowledge.types.js';
import { sha256, slugify } from './text.js';

/**
 * Splits a markdown source into one chunk per `## heading`. The `# title` line names the source; text
 * before the first `##` becomes an "Overview" chunk. Each chunk's id is `<sourceId>#<heading-slug>`, so
 * it stays stable while its wording changes, and its hash tells when the extraction must be redone.
 */
export function chunkMarkdown(sourceId: string, markdown: string): { title: string; chunks: Chunk[] } {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let title = sourceId;
  const sections: { heading: string; body: string[] }[] = [];
  let current: { heading: string; body: string[] } | null = null;

  for (const line of lines) {
    const h1 = /^#\s+(.+)$/.exec(line);
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h1 && !h2) {
      title = h1[1].trim();
      continue;
    }
    if (h2) {
      current = { heading: h2[1].trim(), body: [] };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { heading: 'Tổng quan', body: [] };
      sections.push(current);
    }
    current.body.push(line);
  }

  const used = new Map<string, number>();
  const chunks: Chunk[] = [];
  for (const section of sections) {
    // Unwrap hard-wrapped paragraphs so a sentence is not split by a newline in the embedding input.
    const content = section.body
      .join('\n')
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean)
      .join('\n\n');
    if (!content) continue;
    const slug = slugify(section.heading) || 'section';
    const seen = used.get(slug) ?? 0;
    used.set(slug, seen + 1);
    const id = `${sourceId}#${seen ? `${slug}-${seen + 1}` : slug}`;
    chunks.push({
      id,
      sourceId,
      sourceTitle: title,
      heading: section.heading,
      content,
      hash: sha256(`${title}\n${section.heading}\n${content}`),
    });
  }
  return { title, chunks };
}

/** What gets embedded for a chunk: the headings carry most of its topic. */
export function chunkEmbeddingText(chunk: Pick<Chunk, 'sourceTitle' | 'heading' | 'content'>): string {
  return `${chunk.sourceTitle} - ${chunk.heading}. ${chunk.content}`;
}
