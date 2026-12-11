import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
} from "lucide-react";
import { useEffect, useState } from "react";
import { DocContent } from "@/components/DocContent";
import { Sidebar } from "@/components/Sidebar";
import { TableOfContents } from "@/components/TableOfContents";
import {
  GIT_REPO,
  loadDocPage,
  type DocPageMeta,
  type LoadedDocPage,
} from "@/lib/docs";
import { Link } from "@/lib/router";

interface DocsPageProps {
  pageMeta: DocPageMeta;
  mobileNavOpen: boolean;
  onCloseMobileNav: () => void;
}

export function DocsPage({
  pageMeta,
  mobileNavOpen,
  onCloseMobileNav,
}: DocsPageProps) {
  const [loaded, setLoaded] = useState<LoadedDocPage | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadDocPage(pageMeta.id).then((data) => {
      if (!cancelled) {
        setLoaded(data);
        document.title = `${data.meta.title} · GamingTS 文档`;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pageMeta.id]);

  const handleCopyMarkdown = async () => {
    if (!loaded) return;
    await navigator.clipboard.writeText(loaded.rawMarkdown);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1600);
  };

  const githubUrl = `https://github.com/${GIT_REPO.user}/${GIT_REPO.repo}/blob/${GIT_REPO.branch}/${pageMeta.githubPath}`;

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1">
      <Sidebar
        currentPage={pageMeta}
        mobileOpen={mobileNavOpen}
        onCloseMobile={onCloseMobileNav}
      />

      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[780px]">
          {/* Breadcrumbs */}
          <nav
            aria-label="面包屑导航"
            className="mb-4 flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--label-secondary)]"
          >
            <Link to="/" className="hover:text-[var(--label-primary)]">
              首页
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--label-tertiary)]" />
            <Link
              to={`/docs/${pageMeta.section}`}
              className="hover:text-[var(--label-primary)]"
            >
              {pageMeta.sectionTitle}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--label-tertiary)]" />
            <span className="font-medium text-[var(--label-primary)]">
              {pageMeta.title}
            </span>
          </nav>

          {/* Page Header */}
          <header className="mb-8 border-b border-[var(--separator)] pb-6">
            <h1 className="text-3xl font-bold tracking-[-0.028em] text-[var(--label-primary)] sm:text-[38px] sm:leading-[1.16]">
              {pageMeta.title}
            </h1>
            {pageMeta.description && (
              <p className="mt-3 text-[16.5px] leading-relaxed text-[var(--label-secondary)]">
                {pageMeta.description}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-[12.5px] text-[var(--label-tertiary)]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  <span>约 {pageMeta.readingTimeMin} 分钟阅读</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-1 text-[12px] font-medium text-[var(--label-secondary)] transition-colors hover:border-[var(--separator-strong)] hover:text-[var(--label-primary)]"
                >
                  {copiedMd ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--sys-green)]" />
                      <span>已复制 Markdown</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>复制 Markdown</span>
                    </>
                  )}
                </button>

                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-1 text-[12px] font-medium text-[var(--label-secondary)] transition-colors hover:border-[var(--separator-strong)] hover:text-[var(--label-primary)]"
                >
                  <span>在 GitHub 查看</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </header>

          {/* Article Body */}
          {loaded ? (
            <DocContent segments={loaded.segments} />
          ) : (
            <div className="space-y-4 py-8">
              <div className="h-5 w-2/3 animate-pulse rounded-lg bg-[var(--fill-tertiary)]" />
              <div className="h-4 w-full animate-pulse rounded-lg bg-[var(--fill-tertiary)]" />
              <div className="h-4 w-5/6 animate-pulse rounded-lg bg-[var(--fill-tertiary)]" />
            </div>
          )}

          {/* Previous / Next Cards */}
          {(pageMeta.prev || pageMeta.next) && (
            <nav
              aria-label="上下篇导航"
              className="mt-14 grid grid-cols-1 gap-3 border-t border-[var(--separator)] pt-8 sm:grid-cols-2"
            >
              {pageMeta.prev ? (
                <Link
                  to={pageMeta.prev.url}
                  className="group flex flex-col rounded-2xl border border-[var(--separator)] bg-[var(--bg-grouped)]/60 p-4 transition-colors hover:border-[var(--accent)]"
                >
                  <span className="inline-flex items-center gap-1 text-[12px] text-[var(--label-tertiary)]">
                    <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                    <span>上一篇 · {pageMeta.prev.sectionTitle}</span>
                  </span>
                  <span className="mt-1 text-[15px] font-semibold text-[var(--label-primary)] group-hover:text-[var(--accent)]">
                    {pageMeta.prev.title}
                  </span>
                </Link>
              ) : (
                <div />
              )}

              {pageMeta.next && (
                <Link
                  to={pageMeta.next.url}
                  className="group flex flex-col items-end rounded-2xl border border-[var(--separator)] bg-[var(--bg-grouped)]/60 p-4 text-right transition-colors hover:border-[var(--accent)]"
                >
                  <span className="inline-flex items-center gap-1 text-[12px] text-[var(--label-tertiary)]">
                    <span>下一篇 · {pageMeta.next.sectionTitle}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  <span className="mt-1 text-[15px] font-semibold text-[var(--label-primary)] group-hover:text-[var(--accent)]">
                    {pageMeta.next.title}
                  </span>
                </Link>
              )}
            </nav>
          )}
        </div>
      </main>

      <TableOfContents toc={loaded?.toc ?? []} />
    </div>
  );
}
