import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Link2,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { GtsCodeEditor } from "@/components/GtsCodeEditor";
import { getPresetById, GTS_PRESETS } from "@/lib/presets";
import { useRouter } from "@/lib/router";
import type {
  LiveCompileResult,
  ViewTreeNode,
  VolarCodeMappingView,
} from "@/lib/transpile-client";

type WorkbenchTab = "visual" | "js" | "volar" | "ast" | "view";

export function PlaygroundPage() {
  const { hash, search } = useRouter();
  const initialCode = useMemo(() => {
    const params = new URLSearchParams(search);
    const presetParam = params.get("preset") ?? undefined;
    return getPresetById(presetParam).code;
  }, [search]);

  const [presetId, setPresetId] = useState(() => {
    const params = new URLSearchParams(search);
    return getPresetById(params.get("preset") ?? undefined).id;
  });
  const [code, setCode] = useState(initialCode);
  const [tab, setTab] = useState<WorkbenchTab>("js");
  const [runtimeImportSource, setRuntimeImportSource] = useState(
    "@gi-tcg/gts-runtime",
  );
  const [providerImportSource, setProviderImportSource] =
    useState("@gi-tcg/core/gts");
  const [typeCheckingOnly, setTypeCheckingOnly] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [hoveredMapping, setHoveredMapping] =
    useState<VolarCodeMappingView | null>(null);
  const [selectedSourceRange, setSelectedSourceRange] = useState<{
    start: number;
    length: number;
  } | null>(null);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [result, setResult] = useState<LiveCompileResult | null>(null);

  useEffect(() => {
    document.title = "Playground · GamingTS 文档";
  }, []);

  // Decode shareable code from #code=...
  useEffect(() => {
    if (!hash.startsWith("#code=")) return;
    import("@/lib/transpile-client").then(({ decodeCodeFromHash }) => {
      const decoded = decodeCodeFromHash(hash);
      if (decoded) {
        setCode(decoded);
      }
    });
  }, [hash]);

  // Compile on every edit
  useEffect(() => {
    let cancelled = false;
    import("@/lib/transpile-client").then(({ compileGtsInBrowser }) => {
      if (cancelled) return;
      setResult(
        compileGtsInBrowser(code, {
          runtimeImportSource,
          providerImportSource,
          typeCheckingOnly,
        }),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [code, runtimeImportSource, providerImportSource, typeCheckingOnly]);

  const currentOutputString = useMemo(() => {
    if (!result?.ok) return "";
    if (tab === "js") return result.jsCode;
    if (tab === "volar") return result.volarCode;
    if (tab === "ast") return JSON.stringify(result.ast, null, 2);
    return JSON.stringify(result.viewTree, null, 2);
  }, [result, tab]);

  const activeHighlight = hoveredMapping
    ? {
        start: hoveredMapping.sourceOffset,
        length: hoveredMapping.sourceLength,
      }
    : selectedSourceRange;

  const handleCopyOutput = async () => {
    if (!currentOutputString) return;
    await navigator.clipboard.writeText(currentOutputString);
    setCopiedOutput(true);
    setTimeout(() => setCopiedOutput(false), 1500);
  };

  const handleShare = async () => {
    const { encodeCodeToHash } = await import("@/lib/transpile-client");
    const nextHash = encodeCodeToHash(code);
    window.history.replaceState(null, "", nextHash);
    await navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-5 sm:px-6">
      {/* Top Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] px-4 py-3 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[13px] font-semibold text-[var(--label-primary)]">
            预设示例
          </span>
          {GTS_PRESETS.map((p) => {
            const active = p.id === presetId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPresetId(p.id);
                  setCode(p.code);
                  setHoveredMapping(null);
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

        <div className="flex flex-wrap items-center gap-2">
          {result && (
            <span
              className={`rounded-full px-2.5 py-1 font-mono text-[11.5px] font-medium ${
                result.ok
                  ? "bg-[var(--sys-green-soft)] text-[var(--sys-green)]"
                  : "bg-[var(--sys-red-soft)] text-[var(--sys-red)]"
              }`}
            >
              {result.ok
                ? `编译成功 · ${result.durationMs} ms`
                : "编译失败"}
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
              showSettings
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--separator)] bg-[var(--bg-grouped)] text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>编译选项</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--label-secondary)] transition-colors hover:text-[var(--label-primary)]"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--sys-green)]" />
                <span>已复制分享链接</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                <span>分享代码</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setCode(getPresetById(presetId).code);
              setHoveredMapping(null);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--fill-tertiary)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>重置</span>
          </button>
        </div>
      </div>

      {/* Collapsible Compiler Settings */}
      {showSettings && (
        <div className="mb-4 grid grid-cols-1 gap-3 rounded-2xl border border-[var(--separator)] bg-[var(--bg-grouped)] p-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-[11.5px] font-medium text-[var(--label-secondary)]">
              providerImportSource
            </span>
            <input
              type="text"
              value={providerImportSource}
              onChange={(e) => setProviderImportSource(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-[12.5px] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[11.5px] font-medium text-[var(--label-secondary)]">
              runtimeImportSource
            </span>
            <input
              type="text"
              value={runtimeImportSource}
              onChange={(e) => setRuntimeImportSource(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-[12.5px] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <div className="flex items-end pb-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={typeCheckingOnly}
                onChange={(e) => setTypeCheckingOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>
                Volar <code className="font-mono">typeCheckingOnly</code> 模式
                （模拟 <code className="font-mono">gtsc</code>）
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Dual Pane Workbench */}
      <div className="grid min-h-[580px] flex-1 grid-cols-1 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)] lg:grid-cols-2">
        {/* Left: GTS Source Editor */}
        <div className="flex flex-col border-b border-[var(--separator)] lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-2.5 text-[12.5px]">
            <span className="font-semibold text-[var(--label-primary)]">
              playground.gts
            </span>
            <span className="text-[var(--label-tertiary)]">
              {hoveredMapping
                ? `高亮源码区间 [${hoveredMapping.sourceOffset}..${hoveredMapping.sourceOffset + hoveredMapping.sourceLength}]`
                : `${code.split("\n").length} 行 · ${code.length} 字符`}
            </span>
          </div>

          <GtsCodeEditor
            value={code}
            onChange={(val) => {
              setCode(val);
              setSelectedSourceRange(null);
            }}
            highlightRange={activeHighlight}
            errorLine={result?.error?.line ?? null}
            minHeight={480}
            className="flex-1"
          />

          {result?.error && (
            <div className="border-t border-red-500/25 bg-[var(--sys-red-soft)] px-4 py-3 text-[12.5px] text-[var(--sys-red)]">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  GtsTranspilerError
                  {result.error.line != null
                    ? ` · 第 ${result.error.line} 行, 第 ${result.error.column} 列`
                    : ""}
                </span>
              </div>
              <p className="mt-1 font-mono text-[12px]">
                {result.error.message}
              </p>
            </div>
          )}
        </div>

        {/* Right: Multi-mode Inspector */}
        <div className="flex flex-col bg-[var(--code-bg)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-2">
            <div className="inline-flex flex-wrap rounded-lg bg-[var(--fill-tertiary)] p-0.5">
              {(
                [
                  ["js", "JavaScript"],
                  ["visual", "可视化树"],
                  ["volar", "Volar TS & 映射"],
                  ["ast", "AST 树"],
                  ["view", "View JSON"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    if (id !== "volar") setHoveredMapping(null);
                    if (id !== "visual") setSelectedSourceRange(null);
                  }}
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
              onClick={handleCopyOutput}
              disabled={!currentOutputString}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-medium text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)] disabled:opacity-40"
            >
              {copiedOutput ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--sys-green)]" />
                  <span>已复制</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>复制输出</span>
                </>
              )}
            </button>
          </div>

          {tab === "volar" && result?.ok && (
            <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--bg-canvas)] px-4 py-1.5 text-[11.5px] text-[var(--label-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>
                  共 {result.mappings.length} 条 Volar CodeMapping —
                  悬停下方蓝色高亮片段可同步定位左侧源码
                </span>
              </span>
            </div>
          )}

          {tab === "visual" && result?.ok && (
            <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--bg-canvas)] px-4 py-1.5 text-[11.5px] text-[var(--label-secondary)]">
              <span>
                共解析出 {result.viewTree.length} 棵 define 视图树 —
                点击任意属性节点可高亮左侧对应 GTS 源码区间
              </span>
            </div>
          )}

          <div className="flex-1 overflow-auto p-4 font-mono text-[12.5px] leading-[1.65]">
            {!result ? (
              <div className="text-[var(--label-tertiary)]">
                正在加载编译器…
              </div>
            ) : !result.ok ? (
              <div className="text-[var(--label-tertiary)]">
                请修正左侧语法错误以查看实时输出。
              </div>
            ) : tab === "js" ? (
              <pre className="m-0 whitespace-pre text-[var(--label-primary)]">
                {result.jsCode}
              </pre>
            ) : tab === "visual" ? (
              <VisualViewTree
                nodes={result.viewTree}
                selectedRange={selectedSourceRange}
                onSelectRange={setSelectedSourceRange}
              />
            ) : tab === "volar" ? (
              <VolarMappedView
                code={result.volarCode}
                mappings={result.mappings}
                activeMapping={hoveredMapping}
                onHoverMapping={setHoveredMapping}
              />
            ) : tab === "ast" ? (
              <JsonTreeNode name="Program" value={result.ast} defaultOpen />
            ) : (
              <JsonTreeNode
                name="ViewNodes"
                value={result.viewTree}
                defaultOpen
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function VisualViewTree({
  nodes,
  selectedRange,
  onSelectRange,
}: {
  nodes: ViewTreeNode[];
  selectedRange: { start: number; length: number } | null;
  onSelectRange: (r: { start: number; length: number } | null) => void;
}) {
  if (nodes.length === 0) {
    return (
      <div className="font-sans text-[13px] text-[var(--label-tertiary)]">
        当前文件仅包含标准 TypeScript 语句，未发现顶层 define 语句。
      </div>
    );
  }

  return (
    <div className="space-y-3 font-sans">
      {nodes.map((node, i) => (
        <VisualTreeCard
          key={`${node.name}-${i}`}
          node={node}
          isRoot
          selectedRange={selectedRange}
          onSelectRange={onSelectRange}
        />
      ))}
    </div>
  );
}

function VisualTreeCard({
  node,
  isRoot = false,
  selectedRange,
  onSelectRange,
}: {
  node: ViewTreeNode;
  isRoot?: boolean;
  selectedRange: { start: number; length: number } | null;
  onSelectRange: (r: { start: number; length: number } | null) => void;
}) {
  const isSelected = Boolean(
    node.range &&
      selectedRange &&
      selectedRange.start === node.range[0] &&
      selectedRange.length === node.range[1] - node.range[0],
  );

  const handleSelect = () => {
    if (!node.range) return;
    const len = node.range[1] - node.range[0];
    if (isSelected) {
      onSelectRange(null);
    } else {
      onSelectRange({ start: node.range[0], length: len });
    }
  };

  return (
    <div
      className={`rounded-xl border transition-all ${
        isSelected
          ? "border-[var(--accent)] bg-[var(--accent-soft)]/50 ring-1 ring-[var(--accent)]"
          : "border-[var(--separator)] bg-[var(--bg-elevated)]"
      }`}
    >
      <button
        type="button"
        onClick={handleSelect}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          {isRoot && (
            <span className="rounded-md bg-[var(--sys-purple-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--sys-purple)]">
              define
            </span>
          )}
          {node.isDirectAction ? (
            <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
              ~action
            </span>
          ) : (
            <span className="font-mono text-[13px] font-semibold text-[var(--label-primary)]">
              {node.name}
            </span>
          )}

          {node.positionalTokens.map((pos, idx) => (
            <span
              key={idx}
              title={
                pos.isAutoString
                  ? "小写标识符：编译器自动转换为字符串字面量"
                  : "表达式 / 引用"
              }
              className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${
                pos.isAutoString
                  ? "bg-[var(--sys-teal-soft)] text-[var(--sys-teal)]"
                  : "bg-[var(--fill-tertiary)] text-[var(--label-secondary)]"
              }`}
            >
              {pos.text}
            </span>
          ))}
        </div>

        {node.bindingName && (
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
              node.binding === "private"
                ? "bg-[var(--sys-orange-soft)] text-[var(--sys-orange)]"
                : "bg-[var(--sys-green-soft)] text-[var(--sys-green)]"
            }`}
          >
            as {node.binding === "private" ? "private " : ""}
            {node.bindingName}
          </span>
        )}
      </button>

      {node.named && node.named.attributes.length > 0 && (
        <div className="ml-4 space-y-2 border-l border-[var(--separator-strong)] pb-3 pl-3 pr-3">
          {node.named.attributes.map((child, idx) => (
            <VisualTreeCard
              key={`${child.name}-${idx}`}
              node={child}
              selectedRange={selectedRange}
              onSelectRange={onSelectRange}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function VolarMappedView({
  code,
  mappings,
  activeMapping,
  onHoverMapping,
}: {
  code: string;
  mappings: VolarCodeMappingView[];
  activeMapping: VolarCodeMappingView | null;
  onHoverMapping: (m: VolarCodeMappingView | null) => void;
}) {
  // Build non-overlapping segments from sorted mappings for interactive hover inspection
  const segments = useMemo(() => {
    const sorted = [...mappings]
      .filter(
        (m) =>
          m.generatedOffset >= 0 &&
          m.generatedOffset + m.generatedLength <= code.length,
      )
      .sort((a, b) => a.generatedOffset - b.generatedOffset);

    const out: { text: string; mapping?: VolarCodeMappingView }[] = [];
    let cursor = 0;

    for (const m of sorted) {
      if (m.generatedOffset < cursor) continue;
      if (m.generatedOffset > cursor) {
        out.push({ text: code.slice(cursor, m.generatedOffset) });
      }
      out.push({
        text: code.slice(m.generatedOffset, m.generatedOffset + m.generatedLength),
        mapping: m,
      });
      cursor = m.generatedOffset + m.generatedLength;
    }

    if (cursor < code.length) {
      out.push({ text: code.slice(cursor) });
    }
    return out;
  }, [code, mappings]);

  return (
    <pre className="m-0 whitespace-pre text-[var(--label-primary)]">
      {segments.map((seg, i) => {
        if (!seg.mapping) {
          return <span key={i}>{seg.text}</span>;
        }
        const isActive = activeMapping === seg.mapping;
        return (
          <span
            key={i}
            onMouseEnter={() => onHoverMapping(seg.mapping!)}
            onMouseLeave={() => onHoverMapping(null)}
            title={`source [${seg.mapping.sourceOffset}..${seg.mapping.sourceOffset + seg.mapping.sourceLength}] ↔ generated [${seg.mapping.generatedOffset}..${seg.mapping.generatedOffset + seg.mapping.generatedLength}]`}
            className={`cursor-pointer rounded-xs transition-colors ${
              isActive
                ? "bg-[var(--accent)] text-white"
                : "bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
            }`}
          >
            {seg.text}
          </span>
        );
      })}
    </pre>
  );
}

function JsonTreeNode({
  name,
  value,
  defaultOpen = false,
  depth = 0,
}: {
  name: string;
  value: unknown;
  defaultOpen?: boolean;
  depth?: number;
}) {
  const [open, setOpen] = useState(defaultOpen || depth < 2);

  if (value === null || typeof value !== "object") {
    return (
      <div className="py-0.5 pl-4">
        <span className="text-[var(--label-secondary)]">{name}: </span>
        <span
          className={
            typeof value === "string"
              ? "text-[var(--sys-green)]"
              : typeof value === "number"
                ? "text-[var(--sys-orange)]"
                : "text-[var(--sys-purple)]"
          }
        >
          {JSON.stringify(value)}
        </span>
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries = isArray
    ? value.map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>).filter(
        ([k]) => k !== "loc" && k !== "range" && k !== "start" && k !== "end",
      );

  const nodeType =
    !isArray && "type" in (value as Record<string, unknown>)
      ? String((value as Record<string, unknown>).type)
      : null;

  return (
    <div className={depth === 0 ? "" : "pl-4"}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-left hover:bg-[var(--fill-tertiary)]"
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-[var(--label-tertiary)]" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-[var(--label-tertiary)]" />
        )}
        <span className="font-medium text-[var(--label-primary)]">{name}</span>
        {nodeType && (
          <span
            className={`ml-1 rounded px-1.5 py-0 text-[10.5px] font-semibold ${
              nodeType.startsWith("GTS")
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "bg-[var(--fill-tertiary)] text-[var(--label-secondary)]"
            }`}
          >
            {nodeType}
          </span>
        )}
        <span className="text-[11px] text-[var(--label-tertiary)]">
          {isArray ? `[${entries.length}]` : `{${entries.length}}`}
        </span>
      </button>

      {open && (
        <div className="border-l border-[var(--separator)] ml-2">
          {entries.map(([k, v]) => (
            <JsonTreeNode
              key={k}
              name={k}
              value={v}
              depth={depth + 1}
              defaultOpen={depth < 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
