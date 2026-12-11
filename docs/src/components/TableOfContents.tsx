import { useEffect, useState } from "react";
import type { DocHeading } from "virtual:gts-docs/loaders";

export function TableOfContents({ toc }: { toc: DocHeading[] }) {
  const [activeId, setActiveId] = useState<string>(toc[0]?.id ?? "");

  useEffect(() => {
    setActiveId(toc[0]?.id ?? "");
    if (toc.length === 0) return;

    const elements = toc
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          );
        if (visible.length > 0) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-72px 0px -65% 0px",
        threshold: 0,
      },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [toc]);

  if (toc.length === 0) return null;

  return (
    <aside className="hidden w-[224px] shrink-0 xl:block">
      <div className="sticky top-[52px] max-h-[calc(100vh-52px)] overflow-y-auto px-4 py-8">
        <div className="mb-3 text-[11px] font-semibold tracking-wider text-[var(--label-tertiary)] uppercase">
          本页目录
        </div>
        <ul className="space-y-1 border-l border-[var(--separator)]">
          {toc.map((heading) => {
            const active = heading.id === activeId;
            return (
              <li key={heading.id}>
                <a
                  href={`#${heading.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    const el = document.getElementById(heading.id);
                    if (el) {
                      el.scrollIntoView({ behavior: "smooth", block: "start" });
                      window.history.replaceState(null, "", `#${heading.id}`);
                      setActiveId(heading.id);
                    }
                  }}
                  className={`-ml-px block border-l-2 py-1 text-[12.5px] leading-snug transition-colors ${
                    heading.depth === 3 ? "pl-5" : "pl-3"
                  } ${
                    active
                      ? "border-[var(--accent)] font-medium text-[var(--accent)]"
                      : "border-transparent text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                  }`}
                >
                  {heading.text}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
