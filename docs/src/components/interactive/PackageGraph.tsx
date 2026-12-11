import { ArrowRight, Package } from "lucide-react";
import { useState } from "react";
import { Link } from "@/lib/router";

interface PkgNode {
  id: string;
  npmName: string;
  shortName: string;
  version: string;
  format: "ESM" | "CJS";
  target: string;
  layer: number; // 0..3
  deps: string[];
  summary: string;
  docUrl: string;
}

const PACKAGES: PkgNode[] = [
  {
    id: "transpiler",
    npmName: "@gi-tcg/gts-transpiler",
    shortName: "transpiler",
    version: "0.8.0",
    format: "ESM",
    target: "neutral (Browser + Node)",
    layer: 0,
    deps: [],
    summary:
      "核心编译引擎：Acorn + TS/GTS 插件解析、JS 转译与 SourceMap、Volar 虚拟代码生成、gamingTs 配置解析。",
    docUrl: "/docs/internal/transpiler",
  },
  {
    id: "runtime",
    npmName: "@gi-tcg/gts-runtime",
    shortName: "runtime",
    version: "0.8.0",
    format: "ESM",
    target: "neutral (Browser + Node)",
    layer: 0,
    deps: [],
    summary:
      "独立 MVVM 运行时：提供 defineViewModel、defineSimpleViewModel、defineActionViewModel、createDefine 与 createBinding。",
    docUrl: "/docs/runtime-guide",
  },
  {
    id: "unplugin",
    npmName: "@gi-tcg/unplugin-gts",
    shortName: "unplugin",
    version: "0.8.0",
    format: "ESM",
    target: "Vite / esbuild / Rollup / Webpack / Bun / Unloader",
    layer: 1,
    deps: ["transpiler"],
    summary: "覆盖 9 个子路径出口的统一打包器与运行时加载器插件。",
    docUrl: "/docs/internal/build-plugins",
  },
  {
    id: "prettier",
    npmName: "@gi-tcg/prettier-plugin-gts",
    shortName: "prettier-plugin",
    version: "0.8.0",
    format: "ESM",
    target: "neutral",
    layer: 1,
    deps: ["transpiler"],
    summary:
      "基于 parseLoose 与 Prettier estree 打印器的 .gts 代码格式化插件。",
    docUrl: "/docs/internal/build-plugins",
  },
  {
    id: "language-plugin",
    npmName: "@gi-tcg/gts-language-plugin",
    shortName: "language-plugin",
    version: "0.8.0",
    format: "ESM",
    target: "neutral",
    layer: 1,
    deps: ["transpiler"],
    summary:
      "将 GtsVirtualCode 接入 @volar/language-core，为所有 IDE 与类型检查器提供虚拟 TypeScript 文档。",
    docUrl: "/docs/internal/language-tooling",
  },
  {
    id: "tsc",
    npmName: "@gi-tcg/gtsc",
    shortName: "tsc (gtsc)",
    version: "0.8.0",
    format: "ESM",
    target: "Node.js CLI",
    layer: 2,
    deps: ["language-plugin"],
    summary:
      "封装 @volar/typescript runTsc 的命令行类型检查器，开启 typeCheckingOnly 加速全仓校验。",
    docUrl: "/docs/internal/build-plugins",
  },
  {
    id: "language-server",
    npmName: "@gi-tcg/gts-language-server",
    shortName: "language-server",
    version: "0.8.0",
    format: "ESM",
    target: "Node.js + Browser",
    layer: 2,
    deps: ["language-plugin", "transpiler"],
    summary:
      "完整 LSP 服务器（./node 与 ./browser），集成 TS 服务、诊断、冒号补全、斜体语义 Token 与 CodeLens。",
    docUrl: "/docs/internal/language-tooling",
  },
  {
    id: "ts-ls-plugin",
    npmName: "@gi-tcg/gts-typescript-language-service-plugin",
    shortName: "ts-ls-plugin",
    version: "0.8.0",
    format: "CJS",
    target: "Node.js (TSServer)",
    layer: 2,
    deps: ["language-plugin"],
    summary:
      "TSServer 插件，使普通 .ts 文件能够无障碍导入并推导 .gts 模块的导出类型。",
    docUrl: "/docs/internal/language-tooling",
  },
  {
    id: "language-client-code",
    npmName: "@gi-tcg/gts-language-client-code",
    shortName: "language-client-code",
    version: "0.8.0",
    format: "ESM",
    target: "VS Code",
    layer: 2,
    deps: [],
    summary:
      "为编辑器内 7 种元素关键词（pyro、hydro 等）提供真实 SVG 元素图标与颜色装饰。",
    docUrl: "/docs/internal/language-tooling",
  },
  {
    id: "vscode",
    npmName: "gamingts-vscode",
    shortName: "vscode",
    version: "0.0.23",
    format: "CJS",
    target: "VS Code Extension",
    layer: 3,
    deps: [
      "language-server",
      "ts-ls-plugin",
      "language-client-code",
      "prettier",
    ],
    summary:
      "面向用户的 VS Code 扩展，集成 TextMate 语法、LSP 客户端、元素装饰、Prettier 格式化与内置 TS 扩展补丁。",
    docUrl: "/docs/internal/language-tooling",
  },
];

const LAYER_TITLES = [
  "Layer 0 · 核心基底",
  "Layer 1 · 插件与桥接层",
  "Layer 2 · 服务、CLI 与客户端库",
  "Layer 3 · 编辑器集成",
];

export function PackageGraph({
  title = "交互式 Monorepo 10 包依赖拓扑浏览器",
}: {
  title?: string;
}) {
  const [selectedId, setSelectedId] = useState<string>("transpiler");

  const activePkg = PACKAGES.find((p) => p.id === selectedId) ?? PACKAGES[0];
  const upstreamIds = new Set(activePkg.deps);
  const downstreamIds = new Set(
    PACKAGES.filter((p) => p.deps.includes(activePkg.id)).map((p) => p.id),
  );

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-[13.5px] font-semibold">{title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--label-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            当前选中
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sys-teal)]" />
            直接上游依赖
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sys-purple)]" />
            直接下游消费方
          </span>
        </div>
      </div>

      <div className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((layer) => {
            const nodes = PACKAGES.filter((p) => p.layer === layer);
            return (
              <div
                key={layer}
                className="rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)]/70 p-3"
              >
                <div className="mb-2.5 text-[11px] font-semibold tracking-wider text-[var(--label-tertiary)] uppercase">
                  {LAYER_TITLES[layer]}
                </div>
                <div className="space-y-2">
                  {nodes.map((node) => {
                    const isActive = node.id === selectedId;
                    const isUp = upstreamIds.has(node.id);
                    const isDown = downstreamIds.has(node.id);
                    const dimmed = !isActive && !isUp && !isDown;

                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedId(node.id)}
                        className={`w-full rounded-xl border p-2.5 text-left transition-all ${
                          isActive
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                            : isUp
                              ? "border-[var(--sys-teal)] bg-[var(--sys-teal-soft)]"
                              : isDown
                                ? "border-[var(--sys-purple)] bg-[var(--sys-purple-soft)]"
                                : "border-[var(--separator)] bg-[var(--bg-elevated)] hover:border-[var(--separator-strong)]"
                        } ${dimmed ? "opacity-55 hover:opacity-100" : ""}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-mono text-[12px] font-semibold text-[var(--label-primary)]">
                            {node.shortName}
                          </span>
                          <span className="rounded bg-[var(--fill-tertiary)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--label-secondary)]">
                            {node.format}
                          </span>
                        </div>
                        <div className="mt-1 truncate font-mono text-[10.5px] text-[var(--label-tertiary)]">
                          {node.npmName}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Package Details Inspector */}
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] p-4">
          <div className="min-w-[260px] flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[15px] font-bold text-[var(--label-primary)]">
                {activePkg.npmName}
              </span>
              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                v{activePkg.version}
              </span>
              <span className="rounded-full bg-[var(--fill-tertiary)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--label-secondary)]">
                {activePkg.format} · {activePkg.target}
              </span>
            </div>

            <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--label-secondary)]">
              {activePkg.summary}
            </p>

            <div className="mt-3 flex flex-wrap gap-4 text-[12px]">
              <div>
                <span className="font-semibold text-[var(--sys-teal)]">
                  直接依赖：
                </span>
                <span className="font-mono text-[var(--label-secondary)]">
                  {activePkg.deps.length > 0
                    ? activePkg.deps.join(", ")
                    : "无内部工作区依赖"}
                </span>
              </div>
              <div>
                <span className="font-semibold text-[var(--sys-purple)]">
                  被谁使用：
                </span>
                <span className="font-mono text-[var(--label-secondary)]">
                  {downstreamIds.size > 0
                    ? Array.from(downstreamIds).join(", ")
                    : "终端应用 / 运行时直接消费"}
                </span>
              </div>
            </div>
          </div>

          <Link
            to={activePkg.docUrl}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-[13px] font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            <span>查看相关章节</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
