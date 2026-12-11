import {
  pages,
  searchIndex,
  sections,
  type DocPageMeta,
  type SearchEntry,
} from "virtual:gts-docs/manifest";
import { pageLoaders, type LoadedDocPage } from "virtual:gts-docs/loaders";

export { pages, sections, searchIndex };
export type { DocPageMeta, SearchEntry, LoadedDocPage };

export const GIT_REPO = {
  user: "piovium",
  repo: "gts",
  branch: "main",
};

export function resolveDocPageByPath(pathname: string): DocPageMeta | null {
  const clean = pathname.replace(/\/+$/, "");
  if (clean === "/docs") {
    return pages.find((p) => p.id === "user-guide/index") ?? pages[0] ?? null;
  }
  const normalized = clean.endsWith("/index")
    ? clean.slice(0, -"/index".length)
    : clean;
  const exact = pages.find((p) => p.url === normalized);
  if (exact) return exact;

  // Fallback for shorthand paths like /docs/gts-syntax -> /docs/internal/gts-syntax
  if (normalized.startsWith("/docs/")) {
    const rest = normalized.slice("/docs/".length);
    const bySlug = pages.find((p) => p.slug === rest);
    if (bySlug) return bySlug;
  }
  return null;
}

export function getPagesForSection(sectionId: string): DocPageMeta[] {
  return pages.filter((p) => p.section === sectionId);
}

export async function loadDocPage(id: string): Promise<LoadedDocPage> {
  const loader = pageLoaders[id];
  if (!loader) {
    throw new Error(`Unknown doc page: ${id}`);
  }
  return loader();
}

export interface SearchResult {
  entry: SearchEntry;
  score: number;
  matchedHeading?: { id: string; text: string };
  snippet: string;
}

export function searchDocs(query: string, limit = 16): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return searchIndex.slice(0, 8).map((entry) => ({
      entry,
      score: 1,
      snippet: entry.description || entry.excerpt,
    }));
  }

  const terms = q.split(/\s+/).filter(Boolean);
  const results: SearchResult[] = [];

  for (const entry of searchIndex) {
    const titleLower = entry.title.toLowerCase();
    const descLower = entry.description.toLowerCase();
    const bodyLower = entry.bodyText.toLowerCase();
    const sectionLower = entry.sectionTitle.toLowerCase();

    let score = 0;
    let matchedHeading: { id: string; text: string } | undefined;
    let allMatched = true;

    for (const term of terms) {
      let termScore = 0;
      if (titleLower === term) termScore += 120;
      else if (titleLower.includes(term)) termScore += 60;

      if (descLower.includes(term)) termScore += 28;
      if (sectionLower.includes(term)) termScore += 12;

      for (const h of entry.headings) {
        if (h.text.toLowerCase().includes(term)) {
          termScore += 35;
          if (!matchedHeading) matchedHeading = h;
        }
      }

      if (bodyLower.includes(term)) {
        termScore += 14;
      }

      if (termScore === 0) {
        allMatched = false;
        break;
      }
      score += termScore;
    }

    if (!allMatched) continue;

    // Extract contextual snippet around first term occurrence in body
    let snippet = entry.description || entry.excerpt;
    const firstTerm = terms[0];
    const bodyIdx = bodyLower.indexOf(firstTerm);
    if (bodyIdx !== -1) {
      const start = Math.max(0, bodyIdx - 36);
      const end = Math.min(entry.bodyText.length, bodyIdx + 110);
      snippet =
        (start > 0 ? "…" : "") +
        entry.bodyText.slice(start, end).trim() +
        (end < entry.bodyText.length ? "…" : "");
    }

    results.push({ entry, score, matchedHeading, snippet });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}
