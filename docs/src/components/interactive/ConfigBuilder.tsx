import { Check, Copy, Wrench } from "lucide-react";
import { useMemo, useState } from "react";

type BundlerId =
  | "vite"
  | "tsdown"
  | "esbuild"
  | "rollup"
  | "rolldown"
  | "webpack"
  | "rspack"
  | "bun"
  | "unloader";

const BUNDLERS: {
  id: BundlerId;
  label: string;
  fileName: string;
  extraPkg?: string;
}[] = [
  { id: "vite", label: "Vite / Vitest", fileName: "vite.config.ts" },
  { id: "tsdown", label: "tsdown", fileName: "tsdown.config.ts" },
  { id: "esbuild", label: "esbuild", fileName: "build.mjs" },
  { id: "rollup", label: "Rollup", fileName: "rollup.config.mjs" },
  { id: "rolldown", label: "Rolldown", fileName: "rolldown.config.mjs" },
  { id: "webpack", label: "Webpack", fileName: "webpack.config.mjs" },
  { id: "rspack", label: "Rspack", fileName: "rspack.config.mjs" },
  { id: "bun", label: "Bun Preload", fileName: "bunfig.toml" },
  {
    id: "unloader",
    label: "Node Unloader",
    fileName: "node_preload.ts",
    extraPkg: "unloader",
  },
];

export function ConfigBuilder({
  title = "交互式工程配置生成器",
}: {
  title?: string;
}) {
  const [bundler, setBundler] = useState<BundlerId>("vite");
  const [enableGtsc, setEnableGtsc] = useState(true);
  const [enablePrettier, setEnablePrettier] = useState(true);
  const [providerImport, setProviderImport] = useState("@my-game/provider/gts");
  const [runtimeImport, setRuntimeImport] = useState(
    "@my-game/provider/gts/runtime",
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const selected = BUNDLERS.find((b) => b.id === bundler) ?? BUNDLERS[0];

  const installCmd = useMemo(() => {
    const devDeps = ["@gi-tcg/unplugin-gts"];
    if (selected.extraPkg) devDeps.push(selected.extraPkg);
    if (enableGtsc) devDeps.push("@gi-tcg/gtsc");
    if (enablePrettier) devDeps.push("@gi-tcg/prettier-plugin-gts");
    return `pnpm add @gi-tcg/gts-runtime && pnpm add -D ${devDeps.join(" ")}`;
  }, [selected, enableGtsc, enablePrettier]);

  const packageJsonSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          scripts: {
            ...(enableGtsc
              ? { check: "NODE_OPTIONS=--max-old-space-size=8192 gtsc --noEmit" }
              : {}),
            ...(enablePrettier ? { format: "prettier --write ." } : {}),
          },
          gamingTs: {
            runtimeImportSource: runtimeImport || "@my-game/provider/gts/runtime",
            providerImportSource: providerImport || "@my-game/provider/gts",
          },
        },
        null,
        2,
      ),
    [enableGtsc, enablePrettier, providerImport, runtimeImport],
  );

  const bundlerConfigSnippet = useMemo(() => {
    switch (bundler) {
      case "vite":
        return `import { defineConfig } from "vite";
import gts from "@gi-tcg/unplugin-gts/vite";

export default defineConfig({
  plugins: [gts()],
});`;
      case "tsdown":
        return `import { defineConfig } from "tsdown";
import gts from "@gi-tcg/unplugin-gts/rolldown";

export default defineConfig({
  plugins: [gts()],
});`;
      case "esbuild":
        return `import { build } from "esbuild";
import gts from "@gi-tcg/unplugin-gts/esbuild";

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  outfile: "dist/index.js",
  plugins: [gts()],
});`;
      case "rollup":
        return `import gts from "@gi-tcg/unplugin-gts/rollup";

export default {
  input: "src/index.ts",
  output: { file: "dist/index.js", format: "esm" },
  plugins: [gts()],
};`;
      case "rolldown":
        return `import gts from "@gi-tcg/unplugin-gts/rolldown";

export default {
  input: "src/index.ts",
  plugins: [gts()],
};`;
      case "webpack":
        return `import gts from "@gi-tcg/unplugin-gts/webpack";

export default {
  plugins: [gts()],
};`;
      case "rspack":
        return `import gts from "@gi-tcg/unplugin-gts/rspack";

export default {
  plugins: [gts()],
};`;
      case "bun":
        return `preload = ["@gi-tcg/unplugin-gts/bun/preload"]`;
      case "unloader":
        return `import { register } from "unloader";
import gts from "@gi-tcg/unplugin-gts/unloader";
import { readFileSync } from "node:fs";

register({
  plugins: [
    gts({
      readFileFn: readFileSync,
    }),
  ],
});`;
    }
  }, [bundler]);

  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-[13.5px] font-semibold">{title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[12px]">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={enableGtsc}
              onChange={(e) => setEnableGtsc(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>包含 gtsc 类型检查</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={enablePrettier}
              onChange={(e) => setEnablePrettier(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>包含 Prettier 插件</span>
          </label>
        </div>
      </div>

      <div className="space-y-4 p-4">
        {/* Bundler Selector Pills */}
        <div className="flex flex-wrap gap-1.5">
          {BUNDLERS.map((b) => {
            const active = b.id === bundler;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setBundler(b.id)}
                className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-white"
                    : "bg-[var(--fill-tertiary)] text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>

        {/* Import source inputs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11.5px] font-medium text-[var(--label-secondary)]">
              providerImportSource
            </span>
            <input
              type="text"
              value={providerImport}
              onChange={(e) => setProviderImport(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-1.5 font-mono text-[12.5px] text-[var(--label-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[11.5px] font-medium text-[var(--label-secondary)]">
              runtimeImportSource
            </span>
            <input
              type="text"
              value={runtimeImport}
              onChange={(e) => setRuntimeImport(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-1.5 font-mono text-[12.5px] text-[var(--label-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
        </div>

        {/* Generated Install Command */}
        <SnippetBox
          title="1. 安装依赖"
          code={installCmd}
          copied={copiedKey === "install"}
          onCopy={() => copy("install", installCmd)}
        />

        {/* Two Side-by-Side Config Files */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <SnippetBox
            title="2. package.json"
            code={packageJsonSnippet}
            copied={copiedKey === "pkg"}
            onCopy={() => copy("pkg", packageJsonSnippet)}
          />
          <SnippetBox
            title={`3. ${selected.fileName}`}
            code={bundlerConfigSnippet}
            copied={copiedKey === "cfg"}
            onCopy={() => copy("cfg", bundlerConfigSnippet)}
          />
        </div>
      </div>
    </div>
  );
}

function SnippetBox({
  title,
  code,
  copied,
  onCopy,
}: {
  title: string;
  code: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--separator)] bg-[var(--code-bg)]">
      <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--code-header-bg)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--label-secondary)]">
        <span>{title}</span>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)]"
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
      <pre className="m-0 overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-[var(--label-primary)]">
        {code}
      </pre>
    </div>
  );
}
