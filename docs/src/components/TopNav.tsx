import { Menu, Monitor, Moon, Search, Sun } from "lucide-react";
import { GIT_REPO, sections } from "@/lib/docs";
import { Link, useRouter } from "@/lib/router";
import { useTheme } from "@/lib/theme";
import { GtsLogo } from "./GtsLogo";

interface TopNavProps {
  onOpenSearch: () => void;
  onOpenMobileMenu?: () => void;
  showMobileMenuButton?: boolean;
}

export function TopNav({
  onOpenSearch,
  onOpenMobileMenu,
  showMobileMenuButton = false,
}: TopNavProps) {
  const { pathname } = useRouter();
  const { mode, cycleMode } = useTheme();

  const navItems = [
    ...sections.map((s) => ({
      label: s.title,
      to: `/docs/${s.id}`,
      active: pathname.startsWith(`/docs/${s.id}`),
    })),
    {
      label: "Playground",
      to: "/playground",
      active: pathname.startsWith("/playground"),
    },
  ];

  const themeLabel =
    mode === "system" ? "跟随系统" : mode === "dark" ? "深色" : "浅色";

  return (
    <header className="sticky top-0 z-40 h-[52px] border-b border-[var(--separator)] hig-glass">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          {showMobileMenuButton && onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="打开文档导航"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--label-secondary)] transition-colors hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-[var(--label-primary)] no-underline transition-opacity hover:opacity-85"
          >
            <GtsLogo className="h-6 w-6 shrink-0" />
            <span className="text-[15px] font-semibold tracking-tight">
              Gaming<span className="text-[var(--accent)]">TS</span>
            </span>
          </Link>
        </div>

        <nav
          aria-label="主导航"
          className="hidden items-center gap-1 md:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                item.active
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)]"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="搜索文档"
            className="flex h-8 items-center gap-2 rounded-full border border-[var(--separator)] bg-[var(--fill-tertiary)] px-3 text-[13px] text-[var(--label-secondary)] transition-colors hover:border-[var(--separator-strong)] hover:text-[var(--label-primary)] sm:w-52 sm:justify-between"
          >
            <span className="flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">搜索文档…</span>
            </span>
            <kbd className="hidden rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--label-tertiary)] shadow-xs sm:inline-block">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={cycleMode}
            title={`外观主题：${themeLabel}（点击切换）`}
            aria-label={`切换主题（当前：${themeLabel}）`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--label-secondary)] transition-colors hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)]"
          >
            {mode === "system" ? (
              <Monitor className="h-4 w-4" />
            ) : mode === "dark" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>

          <a
            href={`https://github.com/${GIT_REPO.user}/${GIT_REPO.repo}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub 仓库"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--label-secondary)] transition-colors hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-[18px] w-[18px]"
              aria-hidden="true"
            >
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}
