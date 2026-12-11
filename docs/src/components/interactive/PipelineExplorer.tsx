import { ArrowRight, Cpu, FileCode2, GitBranch, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import type { LiveCompileResult } from "@/lib/transpile-client";

interface StageInfo {
  id: string;
  label: string;
  branch: "shared" | "runtime" | "volar";
  sourceFile: string;
  summary: string;
  highlights: string[];
  extractPreview: (res: LiveCompileResult | null) => string;
}

const SAMPLE_GTS = `define character {
  id 1201 as Barbara;
  tags hydro, catalyst;
  health 10;
}`;

const STAGES: StageInfo[] = [
  {
    id: "source",
    label: "1. .gts 源码",
    branch: "shared",
    sourceFile: "input.gts",
    summary: "标准 ES Module 与 TypeScript 代码混合声明式 define 块。",
    highlights: [
      "仅新增一个上下文关键字 define（顶层且不允许换行）",
      "支持 :expr / :{ stmts } / :ident 快捷语法",
      "兼容所有可擦除 TypeScript 语法（erasableSyntaxOnly）",
    ],
    extractPreview: () => SAMPLE_GTS,
  },
  {
    id: "parse",
    label: "2. Acorn + GTS/TS 解析器",
    branch: "shared",
    sourceFile: "packages/transpiler/src/parse/gts_plugin.ts",
    summary:
      "基于 acorn + @sveltejs/acorn-typescript，叠加 gtsPlugin 生成扩展 ESTree AST。",
    highlights: [
      "strict 模式 parse() 供构建转译使用",
      "loose 模式 parseLoose() 叠加 loosePlugin 与 recordCallLParenPlugin 供 IDE/Prettier 使用",
      "产出 GTSDefineStatement、GTSNamedAttributeDefinition 等 8 种自定义节点",
    ],
    extractPreview: (res) =>
      res?.ast
        ? JSON.stringify(
            {
              type: res.ast.type,
              bodyNodes: res.ast.body.map((n: any) => ({
                type: n.type,
                rootAttribute: n.body?.name?.name,
              })),
            },
            null,
            2,
          )
        : "正在解析 AST…",
  },
  {
    id: "runtime-transform",
    label: "3A. gtsToTs + eraseTs",
    branch: "runtime",
    sourceFile: "packages/transpiler/src/transform/gts.ts",
    summary:
      "将 define 块降级为 SingleAttributeNode 对象与 createBinding/createDefine 调用，并擦除所有 TS 类型注解。",
    highlights: [
      "positionals 包裹为惰性箭头函数 () => [...]",
      "匹配 /^[a-z_]/ 的小写标识符转为字符串字面量",
      "as Name 绑定声明被提升至模块顶部，先于 createDefine 执行",
    ],
    extractPreview: (res) => res?.jsCode || "正在生成…",
  },
  {
    id: "runtime-print",
    label: "4A. esrap + SourceMap",
    branch: "runtime",
    sourceFile: "packages/transpiler/src/transform/index.ts",
    summary:
      "使用 esrap/languages/ts 打印最终 ESM JavaScript 字符串并附带 V3 Source Map。",
    highlights: [
      "零运行时类型开销，可直接交由 Vite/Rollup/Bun/Node 执行",
      "保留精确行列映射用于断点调试与报错定位",
    ],
    extractPreview: (res) => res?.jsCode || "正在生成…",
  },
  {
    id: "volar-walker",
    label: "3B. gtsToTypingsWalker",
    branch: "volar",
    sourceFile: "packages/transpiler/src/transform/volar/walker.ts",
    summary:
      "遍历 AST 构造作用域类型变量、Meta 重写链、required 属性校验与空白提示节点（GTSAttributeNameHintStatement）。",
    highlights: [
      "复杂类型构造通过 __gts_replacement_tag`...` 占位模板发射",
      "支持 mergeMeta 将子块类型回传合并到父块 Meta",
      "自动跳过文件头注释，精准控制 TSServer 自动导入位置",
    ],
    extractPreview: (res) => res?.volarCode || "正在生成…",
  },
  {
    id: "volar-print",
    label: "4B. espolar + applyReplacements",
    branch: "volar",
    sourceFile: "packages/transpiler/src/transform/volar/index.ts",
    summary:
      "通过 espolar 直接生成代码与原生 Volar CodeMapping[]，再展开类型占位模板并同步校准映射偏移量。",
    highlights: [
      "省去 SourceMap VLQ 解码，直接交付 @volar/language-core",
      "同时服务于 VS Code 补全、悬停、跳转定义与 gtsc CLI 检查",
    ],
    extractPreview: (res) => {
      if (!res) return "正在生成…";
      return `// 共生成 ${res.mappings.length} 条双向 CodeMapping\n// 前 4 条映射区间示例：\n${JSON.stringify(res.mappings.slice(0, 4), null, 2)}`;
    },
  },
];

export function PipelineExplorer({
  title = "交互式编译器双管道浏览器",
}: {
  title?: string;
}) {
  const [selectedId, setSelectedId] = useState<string>("parse");
  const [compiled, setCompiled] = useState<LiveCompileResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/transpile-client").then(({ compileGtsInBrowser }) => {
      if (!cancelled) {
        setCompiled(compileGtsInBrowser(SAMPLE_GTS));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const current = STAGES.find((s) => s.id === selectedId) ?? STAGES[0];
  const shared = STAGES.filter((s) => s.branch === "shared");
  const runtime = STAGES.filter((s) => s.branch === "runtime");
  const volar = STAGES.filter((s) => s.branch === "volar");

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-3">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-[13.5px] font-semibold">{title}</span>
        </div>
        <span className="text-[12px] text-[var(--label-tertiary)]">
          点击任意阶段查看真实转换结果
        </span>
      </div>

      <div className="p-4">
        {/* Interactive Flowchart */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {shared.map((stage, i) => (
              <div key={stage.id} className="flex items-center gap-2 flex-1">
                <StageButton
                  stage={stage}
                  active={selectedId === stage.id}
                  onClick={() => setSelectedId(stage.id)}
                />
                {i < shared.length - 1 && (
                  <ArrowRight className="hidden h-4 w-4 shrink-0 text-[var(--label-tertiary)] sm:block" />
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2.5 border-t border-[var(--separator)] pt-3 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--sys-green-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--sys-green)]">
                <Terminal className="h-3 w-3" />
                Runtime 路径
              </span>
              {runtime.map((stage, i) => (
                <div key={stage.id} className="flex items-center gap-2 flex-1 min-w-[140px]">
                  <StageButton
                    stage={stage}
                    active={selectedId === stage.id}
                    onClick={() => setSelectedId(stage.id)}
                  />
                  {i < runtime.length - 1 && (
                    <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-[var(--label-tertiary)] sm:block" />
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                <Cpu className="h-3 w-3" />
                Volar 路径
              </span>
              {volar.map((stage, i) => (
                <div key={stage.id} className="flex items-center gap-2 flex-1 min-w-[140px]">
                  <StageButton
                    stage={stage}
                    active={selectedId === stage.id}
                    onClick={() => setSelectedId(stage.id)}
                  />
                  {i < volar.length - 1 && (
                    <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-[var(--label-tertiary)] sm:block" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Stage Detail Inspector */}
        <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] p-4 lg:grid-cols-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] font-semibold text-[var(--label-primary)]">
                {current.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--separator)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--label-secondary)]">
                <FileCode2 className="h-3 w-3" />
                {current.sourceFile}
              </span>
            </div>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--label-secondary)]">
              {current.summary}
            </p>
            <ul className="mt-3 space-y-1.5 text-[13px] text-[var(--label-primary)]">
              {current.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--separator)] bg-[var(--code-bg)]">
            <div className="border-b border-[var(--separator)] bg-[var(--code-header-bg)] px-3 py-1.5 font-mono text-[11px] text-[var(--label-secondary)]">
              阶段实测输出预览（Barbara 示例）
            </div>
            <pre className="m-0 max-h-56 overflow-auto p-3 font-mono text-[12px] leading-relaxed text-[var(--label-primary)]">
              {current.extractPreview(compiled)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

function StageButton({
  stage,
  active,
  onClick,
}: {
  stage: StageInfo;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-xl border px-3 py-2 text-left text-[12.5px] font-medium transition-all ${
        active
          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-xs"
          : "border-[var(--separator)] bg-[var(--bg-grouped)] text-[var(--label-primary)] hover:border-[var(--separator-strong)]"
      }`}
    >
      {stage.label}
    </button>
  );
}
