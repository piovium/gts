import fs from "node:fs";
import path from "node:path";
import { Marked, type Tokens } from "marked";
import { createHighlighter, type Highlighter } from "shiki";
import type { Plugin, ResolvedConfig } from "vite";

export interface DocSectionMeta {
  id: string;
  title: string;
  description: string;
  icon: string;
  pages: string[];
}

export interface DocPageMeta {
  id: string; // e.g. "user-guide/getting-started"
  section: string;
  sectionTitle: string;
  slug: string; // e.g. "getting-started" or "index"
  url: string; // e.g. "/docs/user-guide/getting-started" or "/docs/user-guide"
  title: string;
  description: string;
  badge?: string;
  readingTimeMin: number;
  githubPath: string;
  prev?: { title: string; url: string; sectionTitle: string };
  next?: { title: string; url: string; sectionTitle: string };
}

export interface DocHeading {
  id: string;
  text: string;
  depth: 2 | 3;
}

export type DocSegment =
  | { type: "html"; html: string }
  | { type: "widget"; widget: string; props: Record<string, unknown> };

export interface SearchEntry {
  id: string;
  url: string;
  section: string;
  sectionTitle: string;
  title: string;
  description: string;
  headings: { id: string; text: string }[];
  excerpt: string;
  bodyText: string;
}

interface CompiledPage {
  meta: DocPageMeta;
  toc: DocHeading[];
  segments: DocSegment[];
  rawMarkdown: string;
  searchEntry: SearchEntry;
}

const VIRTUAL_MANIFEST = "virtual:gts-docs/manifest";
const VIRTUAL_LOADERS = "virtual:gts-docs/loaders";
const VIRTUAL_PAGE_PREFIX = "virtual:gts-docs/page/";
const RESOLVED_PREFIX = "\0gts-docs:";

const CALLOUT_LABELS: Record<string, string> = {
  note: "说明",
  tip: "提示",
  important: "重要",
  warning: "注意",
  caution: "警告",
};

const LANG_ALIASES: Record<string, string> = {
  npm: "bash",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  typescript: "ts",
  javascript: "js",
  "gaming-ts": "gts",
  yml: "yaml",
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replaceAll("\n", "&#10;").replaceAll("\r", "&#13;");
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function parseFrontmatter(raw: string): {
  data: Record<string, string>;
  body: string;
} {
  const normalized = raw.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { data: {}, body: normalized };
  }
  const endIdx = normalized.indexOf("\n---\n", 4);
  if (endIdx === -1) {
    return { data: {}, body: normalized };
  }
  const yamlBlock = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5);
  const data: Record<string, string> = {};
  for (const line of yamlBlock.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    let val = trimmed.slice(colonIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    data[key] = val;
  }
  return { data, body };
}

function slugify(text: string, counts: Map<string, number>): string {
  const base =
    text
      .toLowerCase()
      .trim()
      .replace(/[`~!@#$%^&*()+=[\]{}|\\;:'",.<>/?]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "section";
  const prev = counts.get(base) ?? 0;
  counts.set(base, prev + 1);
  return prev === 0 ? base : `${base}-${prev}`;
}

function estimateReadingTime(text: string): number {
  const cjkChars = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const asciiWords = text
    .replace(/[\u4e00-\u9fff]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const minutes = cjkChars / 380 + asciiWords / 220;
  return Math.max(1, Math.round(minutes));
}

function stripMarkdownForSearch(md: string): string {
  return md
    .replace(/```interactive[\s\S]*?```/g, " ")
    .replace(/```[\w-]*\n([\s\S]*?)```/g, " $1 ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s*(\[![A-Z]+\])?\s*/gm, "")
    .replace(/[*_~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

let highlighterPromise: Promise<Highlighter> | null = null;

async function getHighlighterInstance(repoRoot: string): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const grammarPath = path.resolve(
        repoRoot,
        "packages/vscode/syntaxes/GamingTS.tmLanguage.json",
      );
      const grammarRaw = JSON.parse(fs.readFileSync(grammarPath, "utf8"));
      return createHighlighter({
        themes: ["github-light-default", "github-dark-default"],
        langs: [
          "ts",
          "tsx",
          "js",
          "jsx",
          "json",
          "bash",
          "toml",
          "html",
          "css",
          "markdown",
          "diff",
          {
            ...grammarRaw,
            name: "gts",
            scopeName: grammarRaw.scopeName || "source.gts",
          },
        ],
      });
    })();
  }
  return highlighterPromise;
}

export function gtsDocsPlugin(): Plugin {
  let config: ResolvedConfig;
  let docsDir = "";
  let repoRoot = "";
  let compiledCache: {
    sections: DocSectionMeta[];
    pages: Map<string, CompiledPage>;
    orderedPages: CompiledPage[];
  } | null = null;

  async function compileAll(): Promise<{
    sections: DocSectionMeta[];
    pages: Map<string, CompiledPage>;
    orderedPages: CompiledPage[];
  }> {
    const contentRoot = path.resolve(docsDir, "content");
    const docsContentRoot = path.resolve(contentRoot, "docs");
    const rootMeta = JSON.parse(
      fs.readFileSync(path.resolve(contentRoot, "meta.json"), "utf8"),
    ) as { pages: string[] };

    const highlighter = await getHighlighterInstance(repoRoot);
    const loadedLangs = new Set(highlighter.getLoadedLanguages());
    loadedLangs.add("gaming-ts");

    const sections: DocSectionMeta[] = [];
    const rawItems: {
      sectionMeta: DocSectionMeta;
      slug: string;
      filePath: string;
      rawContent: string;
    }[] = [];

    for (const sectionId of rootMeta.pages) {
      const sectionDir = path.resolve(docsContentRoot, sectionId);
      const sectionMetaPath = path.resolve(sectionDir, "meta.json");
      if (!fs.existsSync(sectionMetaPath)) continue;
      const metaJson = JSON.parse(
        fs.readFileSync(sectionMetaPath, "utf8"),
      ) as Partial<DocSectionMeta>;
      const sectionMeta: DocSectionMeta = {
        id: sectionId,
        title: metaJson.title ?? sectionId,
        description: metaJson.description ?? "",
        icon: metaJson.icon ?? "book",
        pages: metaJson.pages ?? [],
      };
      sections.push(sectionMeta);

      for (const slug of sectionMeta.pages) {
        const mdxPath = path.resolve(sectionDir, `${slug}.mdx`);
        const mdPath = path.resolve(sectionDir, `${slug}.md`);
        const filePath = fs.existsSync(mdxPath) ? mdxPath : mdPath;
        if (!fs.existsSync(filePath)) {
          throw new Error(`Missing doc file for ${sectionId}/${slug}`);
        }
        rawItems.push({
          sectionMeta,
          slug,
          filePath,
          rawContent: fs.readFileSync(filePath, "utf8"),
        });
      }
    }

    const validUrls = new Set<string>();
    const slugToUrl = new Map<string, string>();
    for (const item of rawItems) {
      const url =
        item.slug === "index"
          ? `/docs/${item.sectionMeta.id}`
          : `/docs/${item.sectionMeta.id}/${item.slug}`;
      validUrls.add(url);
      if (!slugToUrl.has(item.slug)) {
        slugToUrl.set(item.slug, url);
      }
    }

    const pages = new Map<string, CompiledPage>();
    const orderedPages: CompiledPage[] = [];

    for (const item of rawItems) {
      const { data: fm, body } = parseFrontmatter(item.rawContent);
      const id = `${item.sectionMeta.id}/${item.slug}`;
      const url =
        item.slug === "index"
          ? `/docs/${item.sectionMeta.id}`
          : `/docs/${item.sectionMeta.id}/${item.slug}`;
      const githubPath = path
        .relative(repoRoot, item.filePath)
        .replaceAll(path.sep, "/");

      const toc: DocHeading[] = [];
      const widgets: { widget: string; props: Record<string, unknown> }[] = [];
      const slugCounts = new Map<string, number>();

      const marked = new Marked({ gfm: true, breaks: false });
      marked.use({
        renderer: {
          code({ text, lang }: Tokens.Code) {
            const rawLang = (lang ?? "").trim().toLowerCase();
            if (rawLang === "interactive") {
              try {
                const parsed = JSON.parse(text) as Record<string, unknown>;
                const widgetName = String(parsed.widget ?? "live-transpile");
                const idx = widgets.length;
                widgets.push({ widget: widgetName, props: parsed });
                return `\n<!--GTS_WIDGET_${idx}-->\n`;
              } catch (err) {
                return `<pre class="hig-code-error">Invalid interactive block: ${escapeHtml(String(err))}</pre>`;
              }
            }

            const mappedLang = LANG_ALIASES[rawLang] ?? rawLang;
            const displayLang = mappedLang || "text";
            let highlightedHtml = "";

            if (
              mappedLang &&
              (loadedLangs.has(mappedLang) || mappedLang === "gts")
            ) {
              try {
                highlightedHtml = highlighter.codeToHtml(text, {
                  lang: mappedLang === "gaming-ts" ? "gts" : mappedLang,
                  themes: {
                    light: "github-light-default",
                    dark: "github-dark-default",
                  },
                  defaultColor: false,
                });
              } catch {
                highlightedHtml = `<pre class="shiki shiki-plain"><code>${escapeHtml(text)}</code></pre>`;
              }
            } else {
              highlightedHtml = `<pre class="shiki shiki-plain"><code>${escapeHtml(text)}</code></pre>`;
            }

            return `<div class="hig-codeblock" data-lang="${escapeAttr(displayLang)}" data-raw="${escapeAttr(text)}">${highlightedHtml}</div>\n`;
          },

          heading({ tokens, depth }: Tokens.Heading) {
            const innerHtml = this.parser.parseInline(tokens);
            const plainText = stripHtmlTags(innerHtml);
            const headingId = slugify(plainText, slugCounts);
            if (depth === 2 || depth === 3) {
              toc.push({ id: headingId, text: plainText, depth });
            }
            return `<h${depth} id="${headingId}" class="hig-heading">${innerHtml}<a class="hig-anchor" href="#${headingId}" aria-label="链接到此小节">#</a></h${depth}>\n`;
          },

          blockquote({ tokens }: Tokens.Blockquote) {
            const inner = this.parser.parse(tokens);
            const match = inner.match(
              /^<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s*|<br\s*\/?>)([\s\S]*)$/i,
            );
            if (match) {
              const kind = match[1].toLowerCase();
              const label = CALLOUT_LABELS[kind] ?? kind;
              const rest = `<p>${match[2]}`;
              return `<aside class="hig-callout hig-callout-${kind}"><div class="hig-callout-title">${label}</div><div class="hig-callout-body">${rest}</div></aside>\n`;
            }
            return `<blockquote>${inner}</blockquote>\n`;
          },

          table(token: Tokens.Table) {
            const headerCells = token.header
              .map((cell, i) => {
                const align = token.align[i]
                  ? ` style="text-align:${token.align[i]}"`
                  : "";
                return `<th${align}>${this.parser.parseInline(cell.tokens)}</th>`;
              })
              .join("");
            const bodyRows = token.rows
              .map((row) => {
                const cells = row
                  .map((cell, i) => {
                    const align = token.align[i]
                      ? ` style="text-align:${token.align[i]}"`
                      : "";
                    return `<td${align}>${this.parser.parseInline(cell.tokens)}</td>`;
                  })
                  .join("");
                return `<tr>${cells}</tr>`;
              })
              .join("");
            return `<div class="hig-table-wrap"><table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>\n`;
          },

          link({ href, title, tokens }: Tokens.Link) {
            let resolvedHref = href;
            if (resolvedHref.startsWith("/docs")) {
              const [pathPart, hashPart] = resolvedHref.split("#");
              const cleanPath = pathPart.replace(/\/+$/, "");
              if (!validUrls.has(cleanPath)) {
                const maybeSlug = cleanPath.split("/").pop() ?? "";
                const fallback = slugToUrl.get(maybeSlug);
                if (fallback) {
                  resolvedHref = hashPart ? `${fallback}#${hashPart}` : fallback;
                } else {
                  console.warn(
                    `[gts-docs] Warning: Broken internal doc link "${href}" in ${id}`,
                  );
                }
              }
            }
            const text = this.parser.parseInline(tokens);
            const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
            const isExternal = /^https?:\/\//i.test(resolvedHref);
            const extra = isExternal
              ? ` target="_blank" rel="noopener noreferrer"`
              : "";
            return `<a href="${escapeAttr(resolvedHref)}"${titleAttr}${extra}>${text}</a>`;
          },
        },
      });

      const rawHtml = await marked.parse(body);
      const segments: DocSegment[] = [];
      const widgetMarker = /<!--GTS_WIDGET_(\d+)-->/g;
      let lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = widgetMarker.exec(rawHtml)) !== null) {
        const htmlChunk = rawHtml.slice(lastIndex, match.index).trim();
        if (htmlChunk) {
          segments.push({ type: "html", html: htmlChunk });
        }
        const widgetIdx = Number(match[1]);
        const widgetDef = widgets[widgetIdx];
        if (widgetDef) {
          segments.push({
            type: "widget",
            widget: widgetDef.widget,
            props: widgetDef.props,
          });
        }
        lastIndex = match.index + match[0].length;
      }
      const tailHtml = rawHtml.slice(lastIndex).trim();
      if (tailHtml) {
        segments.push({ type: "html", html: tailHtml });
      }

      const plainBody = stripMarkdownForSearch(body);
      const description =
        fm.description ||
        plainBody.slice(0, 120) + (plainBody.length > 120 ? "..." : "");

      const meta: DocPageMeta = {
        id,
        section: item.sectionMeta.id,
        sectionTitle: item.sectionMeta.title,
        slug: item.slug,
        url,
        title: fm.title || item.slug,
        description,
        badge: fm.badge,
        readingTimeMin: estimateReadingTime(plainBody),
        githubPath,
      };

      const compiled: CompiledPage = {
        meta,
        toc,
        segments,
        rawMarkdown: body.trim(),
        searchEntry: {
          id,
          url,
          section: item.sectionMeta.id,
          sectionTitle: item.sectionMeta.title,
          title: meta.title,
          description: meta.description,
          headings: toc.map((h) => ({ id: h.id, text: h.text })),
          excerpt: plainBody.slice(0, 220),
          bodyText: plainBody,
        },
      };

      pages.set(id, compiled);
      orderedPages.push(compiled);
    }

    // Populate prev/next links in reading order
    for (let i = 0; i < orderedPages.length; i++) {
      const current = orderedPages[i];
      if (i > 0) {
        const p = orderedPages[i - 1].meta;
        current.meta.prev = {
          title: p.title,
          url: p.url,
          sectionTitle: p.sectionTitle,
        };
      }
      if (i < orderedPages.length - 1) {
        const n = orderedPages[i + 1].meta;
        current.meta.next = {
          title: n.title,
          url: n.url,
          sectionTitle: n.sectionTitle,
        };
      }
    }

    compiledCache = { sections, pages, orderedPages };
    return compiledCache;
  }

  async function ensureCompiled() {
    if (!compiledCache) {
      return compileAll();
    }
    return compiledCache;
  }

  return {
    name: "gts-docs-static-pipeline",

    configResolved(resolved) {
      config = resolved;
      docsDir = resolved.root;
      repoRoot = path.resolve(docsDir, "..");
    },

    resolveId(id) {
      if (
        id === VIRTUAL_MANIFEST ||
        id === VIRTUAL_LOADERS ||
        id.startsWith(VIRTUAL_PAGE_PREFIX)
      ) {
        return RESOLVED_PREFIX + id;
      }
      return null;
    },

    async load(id) {
      if (!id.startsWith(RESOLVED_PREFIX)) return null;
      const virtualId = id.slice(RESOLVED_PREFIX.length);
      const { sections, pages, orderedPages } = await ensureCompiled();

      if (virtualId === VIRTUAL_MANIFEST) {
        const pageMetas = orderedPages.map((p) => p.meta);
        const searchIndex = orderedPages.map((p) => p.searchEntry);
        return `
export const sections = ${JSON.stringify(sections)};
export const pages = ${JSON.stringify(pageMetas)};
export const searchIndex = ${JSON.stringify(searchIndex)};
`;
      }

      if (virtualId === VIRTUAL_LOADERS) {
        const entries = orderedPages.map(
          (p) =>
            `  ${JSON.stringify(p.meta.id)}: () => import(${JSON.stringify(VIRTUAL_PAGE_PREFIX + p.meta.id)})`,
        );
        return `export const pageLoaders = {\n${entries.join(",\n")}\n};\n`;
      }

      if (virtualId.startsWith(VIRTUAL_PAGE_PREFIX)) {
        const pageId = virtualId.slice(VIRTUAL_PAGE_PREFIX.length);
        const page = pages.get(pageId);
        if (!page) {
          throw new Error(`Unknown virtual doc page: ${pageId}`);
        }
        return `
export const meta = ${JSON.stringify(page.meta)};
export const toc = ${JSON.stringify(page.toc)};
export const segments = ${JSON.stringify(page.segments)};
export const rawMarkdown = ${JSON.stringify(page.rawMarkdown)};
`;
      }

      return null;
    },

    handleHotUpdate(ctx) {
      const contentPath = path.resolve(docsDir, "content");
      if (ctx.file.startsWith(contentPath)) {
        compiledCache = null;
        for (const mod of ctx.server.moduleGraph.idToModuleMap.values()) {
          if (mod.id?.startsWith(RESOLVED_PREFIX)) {
            ctx.server.moduleGraph.invalidateModule(mod);
          }
        }
        ctx.server.ws.send({ type: "full-reload" });
      }
    },

    async closeBundle() {
      if (config.command !== "build") return;
      const { sections, orderedPages } = await ensureCompiled();
      const outDir = path.resolve(docsDir, config.build.outDir);
      if (!fs.existsSync(outDir)) return;

      // Emit llms.txt
      const llmsIndexLines = [
        "# GamingTS Documentation",
        "",
        "> TypeScript DSL toolchain for Genius Invokation TCG card definitions.",
        "",
      ];
      for (const section of sections) {
        llmsIndexLines.push(`## ${section.title}`, "");
        for (const page of orderedPages.filter(
          (p) => p.meta.section === section.id,
        )) {
          llmsIndexLines.push(
            `- [${page.meta.title}](${page.meta.url}): ${page.meta.description}`,
          );
        }
        llmsIndexLines.push("");
      }
      fs.writeFileSync(
        path.resolve(outDir, "llms.txt"),
        llmsIndexLines.join("\n"),
        "utf8",
      );

      // Emit llms-full.txt
      const llmsFull = orderedPages
        .map(
          (p) =>
            `# ${p.meta.title} (${p.meta.url})\n\n${p.rawMarkdown}`,
        )
        .join("\n\n---\n\n");
      fs.writeFileSync(
        path.resolve(outDir, "llms-full.txt"),
        llmsFull,
        "utf8",
      );

      // Emit 404.html SPA fallback for static hosts (GitHub Pages, etc.)
      const indexPath = path.resolve(outDir, "index.html");
      if (fs.existsSync(indexPath)) {
        fs.copyFileSync(indexPath, path.resolve(outDir, "404.html"));
      }
    },
  };
}
