# GamingTS Language Features

VS Code language support for [GamingTS](https://gts.piovium.org) — a TypeScript-based DSL for defining Genius Invokation TCG cards.

## Setup

Enable TypeScript Native Preview with a TypeScript 7.1+ SDK and content mappers.
For a configured project, install `@gi-tcg/gts-content-mapper`, list it in the
top-level `contentMappers` array in `tsconfig.json` and include `.gts` files.
The extension contributes a bundled mapper for inferred projects.

The GamingTS language server uses Volar 3 to provide semantic highlighting,
`~action` CodeLens and parser diagnostics. It requests an API connection to
the existing TypeScript server for shortcut completions and attribute signatures.
TypeScript provides type checking, hover, references, navigation and rename.

## Commands

| Command | Description |
|---------|-------------|
| `GamingTS: Restart Language Server` | Restarts both the TypeScript server and the GTS language server. |

## Extension Settings

GTS configuration is read from the `gamingTs` field in your project's `package.json`. See the [GamingTS documentation](https://gts.piovium.org) for available options.
