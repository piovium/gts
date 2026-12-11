# GamingTS Documentation (`@gi-tcg/gts-docs`)

Pure-frontend, static, interactive documentation and live Playground for **GamingTS (GTS)**, designed following **Apple Human Interface Guidelines (HIG)**.

## Stack & Architecture

- **Framework**: Vite 8 + React 19 + Tailwind CSS v4 (100% static SPA, no SSR runtime)
- **Content Pipeline**: Custom build-time Vite plugin (`scripts/vite-plugin-docs.ts`) using `marked` and `shiki` with the repository's real TextMate grammar (`packages/vscode/syntaxes/GamingTS.tmLanguage.json`)
- **In-Browser Compiler**: Bundles `@gi-tcg/gts-transpiler` directly for real-time `.gts` → JavaScript, Volar virtual TypeScript + `CodeMapping`, AST, and runtime `View` tree inspection
- **Static Outputs**: Emits code-split page chunks, `llms.txt`, `llms-full.txt`, and `404.html` SPA fallback inside `dist/`

## Interactive Visual Modules

- **可视化角色卡设计器 (`CardBuilder`)** — Visual character card anatomy synchronized with `.gts` & compiled JS output
- **实时编译器 (`LiveTranspile` & `/playground`)** — Browser-native GTS transpilation with bidirectional Volar mapping & clickable View tree
- **事件总线模拟器 (`EventSimulator`)** — Interactive `on` / `listenTo` / `when` predicate tracer
- **Meta 演化追踪器 (`MetaFlowVisualizer`)** — Compile-time `TMeta` & `mergeMeta` type-check simulator
- **MVVM 双阶段步进器 (`MvvmFlow`)** — Step-by-step `createBinding` / `createDefine` & `WeakMap` View lifecycle
- **Monorepo 依赖拓扑浏览器 (`PackageGraph`)** & **工程配置生成器 (`ConfigBuilder`)**

## Scripts

```bash
# Start dev server with HMR for docs/content/
pnpm dev

# Type-check with TypeScript 6
pnpm typecheck

# Build pure-static site into docs/dist/
pnpm build

# Preview static production build locally
pnpm preview
```

## Static Hosting & Subpath Deployments

Deploy the contents of `docs/dist/` to any static host (GitHub Pages, Cloudflare Pages, Vercel, Netlify, S3, etc.).  
If hosting under a repository subpath (e.g. `https://<user>.github.io/gts/`), set `DOCS_BASE`:

```bash
DOCS_BASE=/gts/ pnpm build
```
