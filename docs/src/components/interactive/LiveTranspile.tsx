import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Play,
  RotateCcw,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { GtsCodeEditor } from "@/components/GtsCodeEditor";
import { getPresetById, GTS_PRESETS } from "@/lib/presets";
import { useRouter } from "@/lib/router";
import type { LiveCompileResult } from "@/lib/transpile-client";

interface LiveTranspileProps {
  preset?: string;
  title?: string;
  showPresets?: boolean;
  height?: number;
}

type OutputTab = "js" | "volar" | "view";

export function LiveTranspile({
  preset = "barbara",
  title = "实时 GTS 编译器",
  showPresets = false,
  height = 280,
}: LiveTranspileProps) {
  const { navigate } = useRouter();
  const initialPreset = useMemo(() => getPresetById(preset), [preset]);
  const [activePresetId, setActivePresetId] = useState(initialPreset.id);
  const [code, setCode] = useState(initialPreset.code);
  const [tab, setTab] = useState<OutputTab>("js");
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<LiveCompileResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    import("@/lib/transpile-client").then(({ compileGtsInBrowser }) => {
      if (cancelled) return;
      setResult(compileGtsInBrowser(code));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const outputText = useMemo(() => {
    if (!result) return "// 正在加载编译器…";
    if (!result.ok) return "";
    if (tab === "js") return result.jsCode;
    if (tab === "volar") return result.volarCode;
    return JSON.stringify(result.viewTree, null, 2);
  }, [result, tab]);

  const handleCopy = async () => {
    if (!outputText) return;
    await navigator.clipboard.writeText(outputText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleOpenPlayground = async () => {
    const { encodeCodeToHash } = await import("@/lib/transpile-client");
    navigate(`/playground${encodeCodeToHash(code)}`);
  };

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
            <Play className="h-3.5 w-3.5 fill-current" />
          </span>
          <span className="text-[13.5px] font-semibold text-[var(--label-primary)]">
            {title}
          </span>
          {result && (
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
                result.ok
                  ? "bg-[var(--sys-green-soft)] text-[var(--sys-green)]"
                  : "bg-[var(--sys-red-soft)] text-[var(--sys-red)]"
              }`}
            >
              {result.ok ? `${result.durationMs} ms` : "语法错误"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Apple Segmented Control */}
          <div className="inline-flex rounded-lg bg-[var(--fill-tertiary)] p-0.5">
            {(
              [
                ["js", "JavaScript"],
                ["volar", "Volar TS"],
                ["view", "View 树"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                  tab === id
                    ? "bg-[var(--bg-elevated)] text-[var(--label-primary)] shadow-xs"
                    : "text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              const p = getPresetById(activePresetId);
              setCode(p.code);
            }}
            title="重置当前代码"
            aria-label="重置代码"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--label-secondary)] transition-colors hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleOpenPlayground}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[12px] font-medium text-[var(--accent)] transition-opacity hover:opacity-85"
          >
            <span>完整 Playground</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Optional Presets Row */}
      {showPresets && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--separator)] bg-[var(--bg-canvas)] px-4 py-2">
          {GTS_PRESETS.map((p) => {
            const active = p.id === activePresetId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActivePresetId(p.id);
                  setCode(p.code);
                }}
                className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-white"
                    : "bg-[var(--fill-tertiary)] text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Split Editor + Output */}
      <div className="grid grid-cols-1 divide-y divide-[var(--separator)] md:grid-cols-2 md:divide-x md:divide-y-0">
        <div className="flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--code-header-bg)] px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--label-secondary)]">
            <span>input.gts（可编辑）</span>
            <span className="text-[var(--label-tertiary)]">
              支持 Tab 缩进
            </span>
          </div>
          <GtsCodeEditor
            value={code}
            onChange={setCode}
            errorLine={result?.error?.line ?? null}
            minHeight={height}
            className="flex-1"
          />
        </div>

        <div className="flex flex-col bg-[var(--code-bg)]">
          <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--code-header-bg)] px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--label-secondary)]">
            <span>
              {tab === "js"
                ? "output.js（已擦除 TS 类型）"
                : tab === "volar"
                  ? "virtual.ts（Volar 类型检查代码）"
                  : "SingleAttributeNode 树"}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!outputText}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] text-[var(--label-secondary)] transition-colors hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)] disabled:opacity-40"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-[var(--sys-green)]" />
                  <span>已复制</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>复制</span>
                </>
              )}
            </button>
          </div>

          <div
            className="relative flex-1 overflow-auto p-3.5 font-mono text-[12.5px] leading-[1.62]"
            style={{ maxHeight: height + 24, minHeight: height }}
          >
            {loading ? (
              <div className="text-[var(--label-tertiary)]">
                正在初始化 @gi-tcg/gts-transpiler…
              </div>
            ) : result?.error ? (
              <div className="rounded-xl border border-red-500/25 bg-[var(--sys-red-soft)] p-3 text-[12.5px] text-[var(--sys-red)]">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    GtsTranspilerError
                    {result.error.line != null
                      ? ` (第 ${result.error.line} 行, 第 ${result.error.column} 列)`
                      : ""}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-[12px] leading-relaxed">
                  {result.error.message}
                </p>
              </div>
            ) : (
              <pre className="m-0 whitespace-pre text-[var(--label-primary)]">
                {outputText}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
