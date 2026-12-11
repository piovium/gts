import { useMemo, useRef, type KeyboardEvent } from "react";
import { getElementColor, tokenizeGtsForEditor } from "@/lib/transpile-client";

interface GtsCodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  highlightRange?: { start: number; length: number } | null;
  errorLine?: number | null;
  minHeight?: number;
  className?: string;
}

export function GtsCodeEditor({
  value,
  onChange,
  highlightRange = null,
  errorLine = null,
  minHeight = 260,
  className = "",
}: GtsCodeEditorProps) {
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const tokens = useMemo(() => tokenizeGtsForEditor(value), [value]);
  const lines = useMemo(() => value.split("\n"), [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const nextValue = value.slice(0, start) + "  " + value.slice(end);
      onChange(nextValue);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const syncScroll = (target: HTMLTextAreaElement) => {
    if (preRef.current) {
      preRef.current.scrollTop = target.scrollTop;
      preRef.current.scrollLeft = target.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = target.scrollTop;
    }
  };

  // Render token overlay, splitting around highlightRange if present
  const renderedOverlay = useMemo(() => {
    if (!highlightRange || highlightRange.length <= 0) {
      return tokens.map((tok, i) => renderToken(tok, i, false));
    }

    const hs = highlightRange.start;
    const he = hs + highlightRange.length;
    const nodes: React.ReactNode[] = [];
    let offset = 0;

    tokens.forEach((tok, i) => {
      const ts = offset;
      const te = offset + tok.text.length;
      offset = te;

      if (te <= hs || ts >= he) {
        nodes.push(renderToken(tok, i, false));
      } else {
        const leftLen = Math.max(0, hs - ts);
        const midEnd = Math.min(tok.text.length, he - ts);
        if (leftLen > 0) {
          nodes.push(
            renderToken(
              { text: tok.text.slice(0, leftLen), kind: tok.kind },
              `${i}-l`,
              false,
            ),
          );
        }
        nodes.push(
          renderToken(
            { text: tok.text.slice(leftLen, midEnd), kind: tok.kind },
            `${i}-m`,
            true,
          ),
        );
        if (midEnd < tok.text.length) {
          nodes.push(
            renderToken(
              { text: tok.text.slice(midEnd), kind: tok.kind },
              `${i}-r`,
              false,
            ),
          );
        }
      }
    });

    return nodes;
  }, [tokens, highlightRange]);

  return (
    <div
      className={`relative flex overflow-hidden bg-[var(--code-bg)] font-mono text-[13px] leading-[1.65] ${className}`}
      style={{ minHeight }}
    >
      {/* Line number gutter */}
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="w-11 shrink-0 select-none overflow-hidden border-r border-[var(--separator)] bg-[var(--code-header-bg)] py-3.5 pr-2.5 text-right text-[11.5px] leading-[1.65] text-[var(--label-tertiary)]"
      >
        {lines.map((_, idx) => {
          const lineNo = idx + 1;
          const isErr = errorLine === lineNo;
          return (
            <div
              key={lineNo}
              className={
                isErr ? "font-semibold text-[var(--sys-red)]" : undefined
              }
            >
              {lineNo}
            </div>
          );
        })}
      </div>

      {/* Synchronized Highlight Layer + Textarea */}
      <div className="relative flex-1 overflow-hidden">
        <pre
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-3.5 font-mono text-[13px] leading-[1.65]"
        >
          {renderedOverlay}
          {"\n"}
        </pre>

        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={(e) => syncScroll(e.currentTarget)}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="GamingTS 源码编辑器"
          className="relative z-10 h-full w-full resize-none overflow-auto bg-transparent p-3.5 font-mono text-[13px] leading-[1.65] text-transparent caret-[var(--accent)] selection:bg-[var(--accent-soft)] focus:outline-none"
          style={{ minHeight }}
        />
      </div>
    </div>
  );
}

function renderToken(
  tok: ReturnType<typeof tokenizeGtsForEditor>[number],
  key: string | number,
  isHighlighted: boolean,
) {
  let colorClass = "text-[var(--label-primary)]";
  let style: React.CSSProperties | undefined;

  switch (tok.kind) {
    case "comment":
      colorClass = "text-[var(--label-tertiary)] italic";
      break;
    case "string":
      colorClass = "text-[var(--sys-green)]";
      break;
    case "number":
      colorClass = "text-[var(--sys-orange)]";
      break;
    case "gts-keyword":
      colorClass = "text-[var(--sys-purple)] font-medium";
      break;
    case "keyword":
      colorClass = "text-[var(--sys-red)]";
      break;
    case "shortcut":
      colorClass = "text-[var(--accent)] font-medium";
      break;
    case "type":
      colorClass = "text-[var(--sys-teal)]";
      break;
    case "element": {
      const hex = getElementColor(tok.text);
      if (hex) {
        style = { color: hex, fontWeight: 600 };
      }
      break;
    }
  }

  return (
    <span
      key={key}
      style={style}
      className={`${colorClass} ${
        isHighlighted
          ? "rounded-xs bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
          : ""
      }`}
    >
      {tok.text}
    </span>
  );
}
