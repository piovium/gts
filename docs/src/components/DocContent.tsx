import { useEffect, useRef } from "react";
import type { DocSegment } from "virtual:gts-docs/loaders";
import { useRouter } from "@/lib/router";
import { CardBuilder } from "./interactive/CardBuilder";
import { ConfigBuilder } from "./interactive/ConfigBuilder";
import { EventSimulator } from "./interactive/EventSimulator";
import { LiveTranspile } from "./interactive/LiveTranspile";
import { MetaFlowVisualizer } from "./interactive/MetaFlowVisualizer";
import { MvvmFlow } from "./interactive/MvvmFlow";
import { PackageGraph } from "./interactive/PackageGraph";
import { PipelineExplorer } from "./interactive/PipelineExplorer";

function HtmlSegment({ html }: { html: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { navigate } = useRouter();

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    // Enhance code blocks with copy & Playground actions
    const blocks = root.querySelectorAll<HTMLElement>(".hig-codeblock");
    for (const block of blocks) {
      if (block.dataset.enhanced === "true") continue;
      block.dataset.enhanced = "true";

      const lang = block.dataset.lang || "text";
      const raw = block.dataset.raw || "";

      const header = document.createElement("div");
      header.className = "hig-codeblock-header";

      const langBadge = document.createElement("span");
      langBadge.className = "font-mono uppercase tracking-wide text-[11px]";
      langBadge.textContent = lang;

      const actions = document.createElement("div");
      actions.className = "flex items-center gap-1.5";

      if (lang === "gts" || lang === "gaming-ts") {
        const playBtn = document.createElement("button");
        playBtn.type = "button";
        playBtn.className =
          "inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--accent)] hover:opacity-85 transition-opacity";
        playBtn.textContent = "在 Playground 中运行";
        playBtn.addEventListener("click", async () => {
          const { encodeCodeToHash } = await import("@/lib/transpile-client");
          navigate(`/playground${encodeCodeToHash(raw)}`);
        });
        actions.appendChild(playBtn);
      }

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className =
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11.5px] font-medium text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)] transition-colors";
      copyBtn.textContent = "复制";
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(raw);
          copyBtn.textContent = "已复制";
          copyBtn.style.color = "var(--sys-green)";
          setTimeout(() => {
            copyBtn.textContent = "复制";
            copyBtn.style.color = "";
          }, 1500);
        } catch {
          // ignore clipboard errors
        }
      });
      actions.appendChild(copyBtn);

      header.appendChild(langBadge);
      header.appendChild(actions);
      block.prepend(header);
    }

    // Intercept internal links for SPA navigation
    const handleLinkClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest("a");
      if (!target) return;
      const href = target.getAttribute("href");
      if (!href) return;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.button !== 0 ||
        target.target === "_blank"
      ) {
        return;
      }
      if (href.startsWith("/")) {
        e.preventDefault();
        navigate(href);
      } else if (href.startsWith("#")) {
        e.preventDefault();
        const id = decodeURIComponent(href.slice(1));
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
        window.history.replaceState(null, "", href);
      }
    };

    root.addEventListener("click", handleLinkClick);
    return () => root.removeEventListener("click", handleLinkClick);
  }, [html, navigate]);

  return (
    <div
      ref={containerRef}
      className="hig-prose"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function DocContent({ segments }: { segments: DocSegment[] }) {
  return (
    <div className="space-y-4">
      {segments.map((seg, idx) => {
        if (seg.type === "html") {
          return <HtmlSegment key={idx} html={seg.html} />;
        }
        switch (seg.widget) {
          case "live-transpile":
            return (
              <LiveTranspile
                key={idx}
                preset={
                  typeof seg.props.preset === "string"
                    ? seg.props.preset
                    : "barbara"
                }
                title={
                  typeof seg.props.title === "string"
                    ? seg.props.title
                    : undefined
                }
                showPresets={Boolean(seg.props.showPresets)}
              />
            );
          case "pipeline-explorer":
            return (
              <PipelineExplorer
                key={idx}
                title={
                  typeof seg.props.title === "string"
                    ? seg.props.title
                    : undefined
                }
              />
            );
          case "mvvm-flow":
            return (
              <MvvmFlow
                key={idx}
                title={
                  typeof seg.props.title === "string"
                    ? seg.props.title
                    : undefined
                }
              />
            );
          case "config-builder":
            return (
              <ConfigBuilder
                key={idx}
                title={
                  typeof seg.props.title === "string"
                    ? seg.props.title
                    : undefined
                }
              />
            );
          case "card-builder":
            return (
              <CardBuilder
                key={idx}
                title={
                  typeof seg.props.title === "string"
                    ? seg.props.title
                    : undefined
                }
              />
            );
          case "event-simulator":
            return (
              <EventSimulator
                key={idx}
                title={
                  typeof seg.props.title === "string"
                    ? seg.props.title
                    : undefined
                }
              />
            );
          case "meta-flow":
            return (
              <MetaFlowVisualizer
                key={idx}
                title={
                  typeof seg.props.title === "string"
                    ? seg.props.title
                    : undefined
                }
              />
            );
          case "package-graph":
            return (
              <PackageGraph
                key={idx}
                title={
                  typeof seg.props.title === "string"
                    ? seg.props.title
                    : undefined
                }
              />
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
