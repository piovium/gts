import { loader } from 'fumadocs-core/source';
import { docs } from 'collections/server';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { docsRoute } from './shared';

export const source = loader({
  source: docs.toFumadocsSource(),
  baseUrl: docsRoute,
  plugins: [lucideIconsPlugin()],
});

// Resolve existing links in both the HTML and Markdown versions of the guides.
const movedPages = new Map([
  ["gts-syntax", "user-guide/gts-syntax"],
  ["internal/gts-syntax", "user-guide/gts-syntax"],
  ["internal/configuration", "user-guide/getting-started"],
  ["internal/build-plugins", "user-guide/getting-started"],
  ["internal/architecture", "internal"],
  ["transpiler", "internal/transpiler"],
  ["language-tooling", "internal/language-tooling"],
]);

export function getDocsPage(slugs: string[]) {
  const target = movedPages.get(slugs.join("/"));
  return source.getPage(target ? target.split("/") : slugs);
}

export function markdownPathToSlugs(segs: string[]) {
  if (segs.length === 0) return [];

  const out = [...segs];
  out[out.length - 1] = out[out.length - 1].replace(/\.md$/, '');
  if (out.length === 1 && out[0] === 'index') out.pop();
  return out;
}

export function slugsToMarkdownPath(slugs: string[]) {
  const segments = [...slugs];
  if (segments.length === 0) {
    segments.push('index.md');
  } else {
    segments[segments.length - 1] += '.md';
  }

  return {
    segments,
    url: `${docsRoute}/${segments.join('/')}`,
  };
}

export async function getLLMText(page: (typeof source)['$inferPage']) {
  const processed = await page.data.getText('processed');

  return `# ${page.data.title} (${page.url})

${processed}`;
}
