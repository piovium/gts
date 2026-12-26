---
title: Repository architecture
description: The transpiler supplies a common grammar to the build, type checker, editor and formatter.
---

![The build plugin takes JavaScript from the transpiler, the content mapper and language server consume projections, and the Prettier plugin consumes the syntax tree.](/figures/toolchain.svg)

## Package boundaries

- **Build.** `unplugin` reads the project configuration for each input file. The [transpiler](/docs/internal/transpiler) produces a JavaScript module and a source map. The module imports the [runtime](/docs/internal/runtime) and the provider’s root ViewModel.
- **Type checking.** `content-mapper` gives TypeScript a virtual module and a map of source positions. The provider’s declarations determine which attributes and arguments are valid.
- **Editing.** `language-server` uses source ranges from the projection and queries the TypeScript project. `vscode` connects the [two servers](/docs/internal/language-tooling). `language-client-code` draws decorations in the editor.
- **Formatting.** `prettier-plugin` prints GTS nodes from the recovery parser and delegates ordinary TypeScript nodes to Prettier’s ESTree printer.

## Integration examples

`examples/provider` supplies a root ViewModel and runtime exports. `examples/local` consumes them as workspace modules. `examples/web` loads their declarations into a virtual file system so the browser workers can check the same source files.
