---
title: Architecture
---

## Monorepo Structure

GTS is a monorepo managed with **pnpm** (workspaces defined in `pnpm-workspace.yaml`). Each package uses [tsdown](https://tsdown.dev) for building, with the root `pnpm build` command orchestrating builds in dependency order via `pnpm -r build`.

```
gts/
├── packages/
│   ├── transpiler/          # Core: parse .gts → transform → emit JS
│   ├── runtime/             # Runtime library (ViewModel, createDefine, createBinding)
│   ├── content-mapper/      # TypeScript 7.1 content mapper
│   ├── language-server/     # LSP server (Node.js + browser entry points)
│   ├── unplugin/            # Build plugin (vite, esbuild, rollup, rspack, webpack, bun)
│   ├── tsc/                 # CLI: gtsc (TypeScript compiler with GTS support)
│   └── vscode/              # VS Code extension (syntax, LSP client)
├── examples/
│   ├── local/               # Dev testing with .gts files
│   ├── provider/            # Example provider (ViewModel definitions)
│   └── web/                 # Vite + web example
└── package.json             # Root workspace definition
```

## Package Map

| Package         | npm Name                                         | Format | Target       | Purpose                                                                  |
| --------------- | ------------------------------------------------ | ------ | ------------ | ------------------------------------------------------------------------ |
| transpiler      | `@gi-tcg/gts-transpiler`                         | ESM    | browser      | Core compilation engine                                                  |
| runtime         | `@gi-tcg/gts-runtime`                            | ESM    | browser      | Runtime library for execution                                            |
| content-mapper  | `@gi-tcg/gts-content-mapper`                    | ESM    | node/browser | TypeScript project integration                                              |
| language-server | `@gi-tcg/gts-language-server`                    | ESM    | node+browser | Full LSP implementation                                                  |
| unplugin        | `@gi-tcg/unplugin-gts`                           | ESM    | browser      | Multi-bundler build plugin (vite, esbuild, rollup, rspack, webpack, bun) |
| tsc             | `@gi-tcg/gtsc`                                   | ESM    | node         | CLI compiler wrapper                                                     |
| vscode          | `gamingts-vscode` (private)                           | CJS    | node         | VS Code extension                                                        |

## Language tooling dependencies

- The build plugins use the transpiler to emit JavaScript. The mapper and DSL server use the same transpiler to produce a TypeScript projection and source locations.
- Both the TypeScript compiler and the TypeScript language server load the content mapper. The `gtsc` wrapper invokes the project’s TypeScript compiler.
- The [GamingTS language server](./language-tooling) uses Volar 3. For type-aware queries it connects to the existing TypeScript language server through the SDK supplied by the editor.
- The VS Code extension starts the DSL server, contributes an inferred-project mapper and requests API sessions from Native Preview.
