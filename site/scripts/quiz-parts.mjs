import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

// Keep Astro's escaped markup, base paths and scoped styles. Only extract the
// explicit, non-nesting templates; the shell and question index stay inline.
export async function splitQuizParts({ dir }) {
  for (const route of ['quiz-v2/', 'quiz-v2/play/', 'quiz-v2/review/']) {
    const file = new URL(`${route}index.html`, dir);
    const html = await readFile(file, 'utf8');
    const version = createHash('sha256').update(html).digest('hex').slice(0, 20);
    const folder = new URL(`quiz-parts/${version}/`, dir);
    const parts = new Map();
    const shell = html.replace(/<template\b[^>]*\bdata-quiz-part="([a-z0-9_-]+)"[^>]*>([\s\S]*?)<\/template>/g,
      (_, slug, body) => {
        if (parts.has(slug) || !body.includes(`-detail="${slug}"`) || /<template\b/.test(body)) {
          throw new Error(`Invalid question template: ${route}${slug}`);
        }
        parts.set(slug, body);
        return '';
      }).replace('quiz-parts/__VERSION__/', `quiz-parts/${version}/`);
    const index = shell.match(/<script\b[^>]*id="qv2[pr]?-(?:session-)?meta"[^>]*>(.*?)<\/script>/s);
    const rows = index && JSON.parse(index[1]);
    if (!rows?.length || rows.length !== parts.size || rows.some(row => !parts.has(row.slug)) ||
        !shell.includes(`quiz-parts/${version}/`) || shell.includes('data-quiz-part=')) {
      throw new Error(`Incomplete question extraction on ${route}`);
    }
    await mkdir(folder, { recursive: true });
    for (const [slug, body] of parts) {
      await writeFile(new URL(`${slug}.json`, folder), JSON.stringify({ slug, body }));
    }
    await writeFile(file, shell);
    console.log(`[quiz-parts] ${route}: ${parts.size} questions, ${Buffer.byteLength(shell)} shell bytes`);
  }
}
