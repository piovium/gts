# @gi-tcg/gts-language-server

Run the GamingTS language server (`gts-language-server --stdio` on Node)
alongside the TypeScript language server. TypeScript handles ordinary editor
features such as hover, navigation and manual completion. GamingTS adds
features specific to `.gts` syntax.

## Required client support

### Synchronize documents with both servers

Enable `@gi-tcg/gts-content-mapper` in the TypeScript project. Send
`textDocument/didOpen`, `textDocument/didChange` and `textDocument/didClose`
to both servers for `.gts` files (language ID `gaming-ts`). Use the same
`file:` URI and original source text. GamingTS skips TypeScript queries if
the project snapshot and editor text differ.

### Forward TypeScript API connection requests

Handle `gamingTs/typescriptApiConnection`, a **server-to-client** request
with no parameters. Ask the running TypeScript server for a fresh API
connection each time. GamingTS reuses the connection and requests a new
one after a TypeScript server restart.

| Host | How to obtain the connection | Return to GamingTS |
| --- | --- | --- |
| [Node over stdio][stdio] | Send `custom/initializeAPISession` with `{}` to TypeScript and read `pipe` from the response. | `{ pipe, packageJsonPath }` |
| [VS Code][vscode] | Call `await sdk.initializeAPIConnection()` for the pipe and read `sdk.packageJsonPath`. | `{ pipe, packageJsonPath }` |
| [Browser][web] | Enable `enableAPI` in the [TypeScript worker][worker] and forward the request as `custom/initializeAPISession`. | `{ pipe }` |

Both fields are strings. On Node, `packageJsonPath` must point to the
running TypeScript SDK's `package.json` so GamingTS can load its matching
API and AST modules.

If TypeScript is unavailable, return `null`. Parse diagnostics, decoration
ranges and `~action` CodeLens labels still work. Type-aware completion,
signature help and suppression of duplicate parse diagnostics require a
connection.

## Recommended client support

- **Trigger characters.** Send `textDocument/completion` to GamingTS on
  `:` and `textDocument/signatureHelp` on a space after an attribute name.
  Include `context.triggerCharacter` in both requests.
- **[Decorations][decoration].** Request `gamingTs/attributeRanges` from
  GamingTS with `{ textDocument: { uri } }`. The response contains
  `attributes` and `unquotedStringLiterals`, both arrays of LSP ranges in
  the original document. The client highlights these ranges and matches
  element names locally for icons and colors.
- **[Completion filtering][completion].** For `.gts` files, hide items
  whose labels start with `__gts_` in TypeScript's `textDocument/completion`
  results. Handle both item arrays and `CompletionList` responses.

[stdio]: https://github.com/piovium/gts/blob/main/packages/language-server/__tests__/stdio.test.ts
[vscode]: https://github.com/piovium/gts/blob/main/packages/vscode/src/extension.ts
[web]: https://github.com/piovium/gts/blob/main/examples/web/src/client.ts
[worker]: https://github.com/piovium/gts/blob/main/examples/web/src/ls-workers/ts.worker.ts
[decoration]: https://github.com/piovium/gts/blob/main/packages/language-client-code/src/decoration.ts
[completion]: https://github.com/piovium/gts/blob/main/packages/language-client-code/src/completion.ts
