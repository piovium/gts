import {
  ArrowRight,
  Code2,
  FileText,
  Hash,
  Search,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchDocs } from "@/lib/docs";
import { useRouter } from "@/lib/router";

interface SpotlightSearchProps {
  open: boolean;
  onClose: () => void;
}

export function SpotlightSearch({ open, onClose }: SpotlightSearchProps) {
  const { navigate } = useRouter();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => searchDocs(query, 14), [query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
      return;
    }
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const totalItems = results.length + (query.trim() ? 0 : 1);

  const selectResult = (idx: number) => {
    if (!query.trim() && idx === results.length) {
      onClose();
      navigate("/playground");
      return;
    }
    const item = results[idx];
    if (!item) return;
    const targetUrl = item.matchedHeading
      ? `${item.entry.url}#${item.matchedHeading.id}`
      : item.entry.url;
    onClose();
    navigate(targetUrl);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-[12vh] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Spotlight 搜索文档"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[640px] overflow-hidden rounded-2xl border border-[var(--separator-strong)] hig-glass-strong shadow-[var(--shadow-modal)]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((prev) => (prev + 1) % Math.max(1, totalItems));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex(
              (prev) =>
                (prev - 1 + Math.max(1, totalItems)) % Math.max(1, totalItems),
            );
          } else if (e.key === "Enter") {
            e.preventDefault();
            selectResult(activeIndex);
          }
        }}
      >
        <div className="flex items-center gap-3 border-b border-[var(--separator)] px-4 py-3.5">
          <Search className="h-5 w-5 shrink-0 text-[var(--accent)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索用户指南、ViewModel API、语法规则或错误排查…"
            className="w-full bg-transparent text-[15px] text-[var(--label-primary)] placeholder:text-[var(--label-tertiary)] focus:outline-none"
          />
          <kbd className="rounded-md border border-[var(--separator)] bg-[var(--fill-tertiary)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--label-tertiary)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Sparkles className="mb-2.5 h-7 w-7 text-[var(--label-tertiary)]" />
              <p className="text-[14px] font-medium text-[var(--label-primary)]">
                未找到与 “{query}” 匹配的文档
              </p>
              <p className="mt-1 text-[13px] text-[var(--label-secondary)]">
                试试搜索 <code className="font-mono">defineViewModel</code>、
                <code className="font-mono">mergeMeta</code>、
                <code className="font-mono">shortcut</code> 或{" "}
                <code className="font-mono">vite</code>
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {results.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li key={item.entry.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectResult(idx)}
                      className={`flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        isActive
                          ? "bg-[var(--accent-soft)] text-[var(--label-primary)]"
                          : "hover:bg-[var(--fill-tertiary)]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <FileText
                            className={`h-4 w-4 shrink-0 ${
                              isActive
                                ? "text-[var(--accent)]"
                                : "text-[var(--label-tertiary)]"
                            }`}
                          />
                          <span className="text-[14px] font-semibold">
                            {item.entry.title}
                          </span>
                          <span className="rounded-full bg-[var(--fill-tertiary)] px-2 py-0.5 text-[11px] font-medium text-[var(--label-secondary)]">
                            {item.entry.sectionTitle}
                          </span>
                          {item.matchedHeading && (
                            <span className="inline-flex items-center gap-0.5 text-[12px] text-[var(--accent)]">
                              <Hash className="h-3 w-3" />
                              {item.matchedHeading.text}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 pl-6 text-[12.5px] leading-relaxed text-[var(--label-secondary)]">
                          {item.snippet}
                        </p>
                      </div>
                      <ArrowRight
                        className={`mt-1 h-4 w-4 shrink-0 transition-opacity ${
                          isActive
                            ? "text-[var(--accent)] opacity-100"
                            : "opacity-0"
                        }`}
                      />
                    </button>
                  </li>
                );
              })}

              {!query.trim() && (
                <li className="pt-1">
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(results.length)}
                    onClick={() => selectResult(results.length)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--separator)] px-3 py-2.5 text-left transition-colors ${
                      activeIndex === results.length
                        ? "bg-[var(--accent-soft)]"
                        : "hover:bg-[var(--fill-tertiary)]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Code2 className="h-4 w-4 text-[var(--accent)]" />
                      <span className="text-[13.5px] font-medium">
                        打开交互式 GTS Playground
                      </span>
                    </div>
                    <span className="text-[12px] text-[var(--label-tertiary)]">
                      实时编译 JS / Volar / AST
                    </span>
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-2 text-[11.5px] text-[var(--label-tertiary)]">
          <span>↑↓ 移动选择 · Enter 打开</span>
          <span>纯静态本地索引 · 零后端请求</span>
        </div>
      </div>
    </div>
  );
}
