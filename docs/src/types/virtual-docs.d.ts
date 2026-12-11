declare module "virtual:gts-docs/manifest" {
  export interface DocSectionMeta {
    id: string;
    title: string;
    description: string;
    icon: string;
    pages: string[];
  }

  export interface DocPageMeta {
    id: string;
    section: string;
    sectionTitle: string;
    slug: string;
    url: string;
    title: string;
    description: string;
    badge?: string;
    readingTimeMin: number;
    githubPath: string;
    prev?: { title: string; url: string; sectionTitle: string };
    next?: { title: string; url: string; sectionTitle: string };
  }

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

  export const sections: DocSectionMeta[];
  export const pages: DocPageMeta[];
  export const searchIndex: SearchEntry[];
}

declare module "virtual:gts-docs/loaders" {
  import type { DocPageMeta } from "virtual:gts-docs/manifest";

  export interface DocHeading {
    id: string;
    text: string;
    depth: 2 | 3;
  }

  export type DocSegment =
    | { type: "html"; html: string }
    | { type: "widget"; widget: string; props: Record<string, unknown> };

  export interface LoadedDocPage {
    meta: DocPageMeta;
    toc: DocHeading[];
    segments: DocSegment[];
    rawMarkdown: string;
  }

  export const pageLoaders: Record<string, () => Promise<LoadedDocPage>>;
}
