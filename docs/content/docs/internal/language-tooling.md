---
title: Language Tooling
---

## Two language servers

Use TypeScript 7.1 or later. Install `@gi-tcg/gts-content-mapper` in the project and add it to the top level of `tsconfig.json`.

```json
{
  "contentMappers": [{ "package": "@gi-tcg/gts-content-mapper" }],
  "include": ["src/**/*.ts", "src/**/*.gts"]
}
```

The mapper resolves the provider and runtime from the nearest `package.json` and accepts overrides in the mapper’s `options`. Enable `initializationOptions.runExternalCode` on the TypeScript server only in trusted workspaces.

| Process | Language IDs | Responsibility |
| --- | --- | --- |
| `tsc --lsp --stdio` | TypeScript, JavaScript and `gaming-ts` | Semantic tokens, project state, type diagnostics, hover, references, rename, navigation and standard completions |
| `gts-language-server --stdio` | `gaming-ts` | Attribute ranges, CodeLens, parser diagnostics, shortcut completions and attribute signature help |

Each client sends its own document synchronization notifications. Both servers see the same unsaved GTS text. Only the TypeScript server handles TypeScript documents.

### Connecting the servers

Register the following custom request handler before starting the DSL client. Resolve `packageJsonPath` to the absolute path of the TypeScript package manifest for the running TS server.

```ts
gts.onRequest("gamingTs/typescriptApiConnection", async () => {
  const { pipe } = await ts.sendRequest("custom/initializeAPISession", {});
  return { pipe, packageJsonPath };
});
```

Every request needs a fresh pipe. The DSL server imports `typescript/async` and `typescript/ast` from the matching SDK. It reuses the API connection and releases each snapshot after the query. If the TS process restarts, the DSL server requests a new pipe and retries once.

VS Code uses Native Preview’s `initializeAPIConnection()` and contributes a bundled mapper for inferred projects. The web playground calls `server.initializeAPIConnection()` in the TypeScript Worker after LSP initialization. Each call opens an SDK session on the running server and returns a private channel name. The DSL Worker calls `connectAPI(pipe)` and uses the same snapshot, mapping and checker queries as Node. Both clients leave unsaved document synchronization to the editor.

## DSL features

- The Volar plugin caches a projection per immutable source document. It puts a `~action` CodeLens at the first implicit action.
- A standalone DSL server reports parse errors. With a TypeScript connection it checks whether the mapper has already reported the same error.
- Typing `:` asks the TS project for completions at the generated member access. A space after an attribute requests the resolved signature at its generated opening parenthesis.
- If the editor cannot supply an SDK, it can return `null`. Syntax-based features remain available.

### Editor decorations

Send `gamingTs/attributeRanges` to the DSL server with `{ textDocument: { uri } }` after opening the document. The result is `{ attributes: Range[], unquotedStringLiterals: Range[] }`. Both arrays use LSP ranges in the original text. The first includes quoted attribute names. The second covers identifiers that the transpiler converts to string literals. Both arrays are empty for a closed document or a parse failure. Discard results if the document has changed since the request.

VS Code and Monaco use the same helper after the DSL client starts. All options default to `true`. Element icons take precedence over attribute names, which take precedence over unquoted strings. For example, in `tags hydro, catalyst;`, `hydro` gets an icon and `catalyst` gets the string color. Disabling element icons gives both values the string color. Disabling both `attributes` and `unquotedStringLiterals` skips the request. Element icons use local text and also work without a client.

```ts
import { registerDecorations } from "@gi-tcg/gts-language-client-code/decoration";

const subscriptions = registerDecorations(vscode, gts, {
  attributes: true,
  elementIcons: true,
  unquotedStringLiterals: true,
});
// When the editor shuts down
for (const subscription of subscriptions) subscription.dispose();
```

## TypeScript projection

`projectGts` uses the loose parser with call-parenthesis tracking. The typing walker builds the type checks and editor hints. The printer writes TypeScript using `espolar` and records UTF-16 offsets.

### Typing Walker (`volar/walker.ts`)

The `gtsToTypingsWalker` visitor generates type information by maintaining stacks:

- **`vmDefTypeIdStack`** — tracks the type of the current ViewModel's definition (what attributes are available)
- **`metaTypeIdStack`** — tracks the current meta type (accumulated state from attribute calls)
- **`finalMetaTypeIdStack`** — tracks the final meta type after all attributes in a block
- **`attrsOfCurrentVm`** — tracks which attribute names have been used (for required attribute validation)

**Key operations:**

- `enterVMFromRoot(state)` — starts processing a `define` block. Emits type aliases for the root VM's definition type and initial meta type.
- `enterVMFromAttr(state, returningId)` — enters a nested ViewModel from an attribute's return type (e.g., `skill` attribute returns a `SkillVM`).
- `exitVM(state)` — validates that all required attributes have been provided. Emits a type check that produces an error if required attributes are missing.
- `enterAttr(state, attrName)` — prepares to call an attribute. Creates a typed variable that combines the current meta with the VM definition.
- `exitAttr(state, returningId)` — updates the meta type based on the attribute's return type (some attributes can rewrite the meta, e.g., adding variable names).
- `insertHintStatement(state, whiteSpaceStart, whiteSpaceEnd)` — inserts a synthetic `GTSAttributeNameHintStatement` node that maps whitespace regions inside `define` blocks to virtual code. When printed, this becomes `__gts_attr_obj.  ;` where the whitespace is source-mapped. This enables TypeScript to provide attribute name completions when the user's cursor is in whitespace areas between attributes in a `define` block.
- `genBindingTyping(state, info)` — generates a type for a binding export (the `as` clause).

### Mapping positions

`projectGts` produces `{ text, segments, decorations }`. The printer records the mapping's `usage` and optional `decoration` independently. Attribute names and unquoted string values keep their source mappings. The implicit action stub has a diagnostic mapping and a separate CodeLens range. Volar reads the original ranges in `decorations` for highlighting, signature help and lenses.

The content mapper calls `toTypeScriptMappings(projection)` to serialize the segments. This projection step assigns TypeScript feature flags, removes diagnostic points that would hide exact tokens and adds completion positions at generated boundaries. A run of whitespace after a bare shortcut stays compact in `segments` and expands to one exact mapping per cursor position only during serialization.
