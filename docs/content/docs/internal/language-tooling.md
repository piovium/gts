---
title: Editor and type checker
description: TypeScript owns the project and virtual files. The GTS language server adds features tied to the original syntax.
---

![The editor synchronizes GTS text with both servers. The GTS server queries the TypeScript server through its SDK. Only TypeScript needs the content mapper.](/figures/editor.svg)

## Project lifetime

Both the compiler and the TypeScript language server use `packages/content-mapper`. A mapper connection keeps configuration per open project. In Node, the mapper snapshots package manifests and records which paths affect the project, including places where a new manifest could change resolution. The same snapshot determines the configuration identity and the options for each file.

For each transform, the mapper requests a [projection](/docs/internal/transpiler) and returns virtual TypeScript plus UTF-16 span mappings. It expands whitespace completion ranges into individual cursor positions. Formatting stays with the Prettier plugin.

## A request across both servers

1. The editor sends the current document to both servers. The GTS server caches source ranges for that document snapshot.
2. Typing `:` requests member completions. A space immediately after an attribute name requests signature help.
3. The GTS server reads a TypeScript project snapshot through the SDK. It skips the query if the snapshot’s original text differs from the editor text.
4. TypeScript’s span map selects virtual positions for the requested feature. The GTS server queries the language service or checker and releases the snapshot.

Without an SDK connection, the GTS server can still report parse errors, supply decoration ranges and place CodeLens labels on implicit actions. With a connection, it suppresses parser diagnostics already reported by the mapper.

## Host adapters

| Host | Mapper | TypeScript API connection |
| --- | --- | --- |
| VS Code | Node process over standard I/O. The extension also bundles a mapper for inferred projects. | Native Preview supplies a pipe and the running SDK’s package path. |
| Web example | In-process mapper in the TypeScript worker, with options from the virtual workspace | The editor passes a channel from the TypeScript worker to the GTS worker. |

Both hosts answer `gamingTs/typescriptApiConnection`. The GTS server reuses the session across requests and can reconnect after a TypeScript server restart.
