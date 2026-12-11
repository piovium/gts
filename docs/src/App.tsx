import { useEffect, useState } from "react";
import { SpotlightSearch } from "@/components/SpotlightSearch";
import { TopNav } from "@/components/TopNav";
import { resolveDocPageByPath } from "@/lib/docs";
import { RouterProvider, useRouter } from "@/lib/router";
import { ThemeProvider } from "@/lib/theme";
import { DocsPage } from "@/pages/DocsPage";
import { HomePage } from "@/pages/HomePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PlaygroundPage } from "@/pages/PlaygroundPage";

function AppShell() {
  const { pathname, navigate } = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Global Cmd+K / Ctrl+K / "/" Spotlight shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((open) => !open);
      } else if (
        e.key === "/" &&
        !searchOpen &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const isDocsRoute = cleanPath === "/docs" || cleanPath.startsWith("/docs/");
  const docMeta = isDocsRoute ? resolveDocPageByPath(cleanPath) : null;

  useEffect(() => {
    if (cleanPath === "/") {
      document.title = "GamingTS 文档 · 交互式七圣召唤 DSL";
    }
    setMobileNavOpen(false);
  }, [cleanPath]);

  // Redirect shorthand /docs or /docs/<slug> smoothly to canonical URL
  useEffect(() => {
    if (isDocsRoute && docMeta && docMeta.url !== cleanPath) {
      navigate(docMeta.url, { replace: true });
    }
  }, [isDocsRoute, docMeta, cleanPath, navigate]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--label-primary)]">
      <TopNav
        onOpenSearch={() => setSearchOpen(true)}
        onOpenMobileMenu={() => setMobileNavOpen(true)}
        showMobileMenuButton={Boolean(docMeta)}
      />

      {cleanPath === "/" ? (
        <HomePage onOpenSearch={() => setSearchOpen(true)} />
      ) : cleanPath === "/playground" ? (
        <PlaygroundPage />
      ) : docMeta ? (
        <DocsPage
          pageMeta={docMeta}
          mobileNavOpen={mobileNavOpen}
          onCloseMobileNav={() => setMobileNavOpen(false)}
        />
      ) : (
        <NotFoundPage pathname={cleanPath} />
      )}

      <SpotlightSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <RouterProvider>
        <AppShell />
      </RouterProvider>
    </ThemeProvider>
  );
}
