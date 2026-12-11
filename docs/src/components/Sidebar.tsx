import { BookOpen, Cpu, Layers, X } from "lucide-react";
import { getPagesForSection, sections, type DocPageMeta } from "@/lib/docs";
import { Link } from "@/lib/router";

interface SidebarProps {
  currentPage: DocPageMeta;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function SectionIcon({ id }: { id: string }) {
  if (id === "runtime-guide") return <Layers className="h-3.5 w-3.5" />;
  if (id === "internal") return <Cpu className="h-3.5 w-3.5" />;
  return <BookOpen className="h-3.5 w-3.5" />;
}

export function Sidebar({
  currentPage,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sectionPages = getPagesForSection(currentPage.section);
  const currentSection = sections.find((s) => s.id === currentPage.section);

  const navContent = (
    <div className="flex h-full flex-col">
      {/* Apple Segmented Section Switcher */}
      <div className="p-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--fill-tertiary)] p-1">
          {sections.map((section) => {
            const active = section.id === currentPage.section;
            const shortTitle =
              section.id === "user-guide"
                ? "用户指南"
                : section.id === "runtime-guide"
                  ? "运行时"
                  : "工具链";
            return (
              <Link
                key={section.id}
                to={`/docs/${section.id}`}
                onClick={onCloseMobile}
                className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[11.5px] font-medium transition-all ${
                  active
                    ? "bg-[var(--bg-elevated)] text-[var(--label-primary)] shadow-xs"
                    : "text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                }`}
              >
                <SectionIcon id={section.id} />
                <span>{shortTitle}</span>
              </Link>
            );
          })}
        </div>
        {currentSection && (
          <p className="mt-2.5 px-1.5 text-[12px] leading-relaxed text-[var(--label-tertiary)]">
            {currentSection.description}
          </p>
        )}
      </div>

      <div className="mx-3 border-t border-[var(--separator)]" />

      {/* Pages in active section */}
      <nav
        aria-label={currentSection?.title || "章节目录"}
        className="flex-1 overflow-y-auto px-3 py-3"
      >
        <div className="mb-2 px-2 text-[11px] font-semibold tracking-wider text-[var(--label-tertiary)] uppercase">
          {currentSection?.title} · {sectionPages.length} 篇
        </div>
        <ul className="space-y-0.5">
          {sectionPages.map((page) => {
            const active = page.id === currentPage.id;
            return (
              <li key={page.id}>
                <Link
                  to={page.url}
                  onClick={onCloseMobile}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] transition-colors ${
                    active
                      ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                      : "text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)]"
                  }`}
                >
                  <span className="truncate">{page.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden w-[288px] shrink-0 border-r border-[var(--separator)] lg:block">
        <div className="sticky top-[52px] h-[calc(100vh-52px)]">
          {navContent}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="文档侧边栏"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex h-full w-[300px] max-w-[85vw] flex-col border-r border-[var(--separator)] hig-glass-strong">
            <div className="flex h-[52px] items-center justify-between border-b border-[var(--separator)] px-4">
              <span className="text-[14px] font-semibold">文档目录</span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="关闭目录"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{navContent}</div>
          </aside>
        </div>
      )}
    </>
  );
}
