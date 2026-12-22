import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createMessageConnection } from "vscode-jsonrpc/node.js";
import type {
  CodeLens,
  FullDocumentDiagnosticReport,
  InitializeResult,
  SemanticTokens,
} from "@volar/language-service-v3";
import { test, expect } from "vitest";

const root = join(import.meta.dirname, "../../..");
const bin = join(root, "packages/language-server/bin/gts-language-server.js");
const text = [
  "// 🎮",
  "define character {",
  "  id 1201 as Barbara;",
  "  tags hydro;",
  "  health 10;",
  "  energy 3;",
  "};",
  "define support { cost 1; :drawCards(1); };",
].join("\r\n");

function installFixture(dir: string) {
  const mapper = join(root, "packages/content-mapper");
  const modules = join(dir, "node_modules");
  mkdirSync(join(modules, "@gi-tcg"), { recursive: true });
  symlinkSync(mapper, join(modules, "@gi-tcg/gts-content-mapper"), "junction");
  const ts = createRequire(join(mapper, "package.json")).resolve(
    "typescript/package.json",
  );
  symlinkSync(dirname(ts), join(modules, "typescript"), "junction");
  for (const file of ["vm.d.ts", "runtime.d.ts"]) {
    copyFileSync(join(root, "examples/provider/dist", file), join(dir, file));
  }
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        module: "preserve",
        target: "esnext",
        types: [],
        skipLibCheck: true,
      },
      contentMappers: [
        {
          package: "@gi-tcg/gts-content-mapper",
          options: {
            providerImportSource: ".",
            runtimeImportSource: "./runtime",
          },
        },
      ],
      include: ["*.gts", "*.ts"],
    }),
  );
}

test.for(["--ts7", "--gts-only"])(
  "%s provides GTS features over stdio",
  async (mode, { onTestFinished }) => {
    const dir = mkdtempSync(join(tmpdir(), "gts-lsp-"));
    const combined = mode === "--ts7";
    if (combined) installFixture(dir);
    const file = join(dir, "a.gts");
    writeFileSync(file, text);
    const uri = pathToFileURL(file).href;
    const textDocument = { uri };
    const child = spawn(process.execPath, [bin, "--stdio", mode], {
      cwd: dir,
      stdio: ["pipe", "pipe", "inherit"],
    });
    const exit = once(child, "exit");
    const client = createMessageConnection(child.stdout, child.stdin);
    onTestFinished(() => {
      client.dispose();
      if (child.exitCode === null) child.kill();
      rmSync(dir, { recursive: true, force: true });
    });
    client.onRequest((method, params) =>
      method === "workspace/configuration"
        ? (params as { items: unknown[] }).items.map(() => null)
        : null,
    );
    client.listen();
    const { capabilities } = await client.sendRequest<InitializeResult>(
      "initialize",
      {
        processId: process.pid,
        rootUri: pathToFileURL(dir).href,
        initializationOptions: combined ? { runExternalCode: true } : {},
        capabilities: {
          workspace: { diagnostics: { refreshSupport: true } },
          textDocument: {
            diagnostic: {},
            codeLens: {},
            semanticTokens: {
              requests: { full: true, range: true },
              tokenTypes: ["method", "variable", "string"],
              tokenModifiers: ["declaration"],
              formats: ["relative"],
            },
          },
        },
      },
    );
    await client.sendNotification("initialized", {});
    await client.sendNotification("textDocument/didOpen", {
      textDocument: { uri, text, languageId: "gaming-ts", version: 1 },
    });
    const legend = capabilities.semanticTokensProvider!.legend;
    const attr = 1 << legend.tokenModifiers.indexOf("gtsAttribute");
    const range = {
      start: { line: 3, character: 0 },
      end: { line: 3, character: 13 },
    };
    const scoped = await client.sendRequest<SemanticTokens>(
      "textDocument/semanticTokens/range",
      { textDocument, range },
    );
    expect(scoped.data).toEqual([
      3,
      2,
      4,
      legend.tokenTypes.indexOf("method"),
      attr,
      0,
      5,
      5,
      legend.tokenTypes.indexOf("string"),
      0,
    ]);
    const full = await client.sendRequest<SemanticTokens>(
      "textDocument/semanticTokens/full",
      { textDocument },
    );
    expect(full.data.length).toBeGreaterThan(scoped.data.length);
    if (combined) {
      expect(
        full.data.some(
          (v, i) => i % 5 === 3 && legend.tokenTypes[v] === "variable",
        ),
      ).toBe(true);
      expect(capabilities.completionProvider?.triggerCharacters).toContain(":");
      expect(capabilities.signatureHelpProvider?.triggerCharacters).toContain(
        " ",
      );
    }
    const lenses = await client.sendRequest<CodeLens[]>(
      "textDocument/codeLens",
      { textDocument },
    );
    expect(lenses).toMatchObject([
      {
        command: { title: "~action" },
        range: { start: { line: 7, character: 25 } },
      },
    ]);

    const diagnostics = () =>
      client.sendRequest<FullDocumentDiagnosticReport>(
        "textDocument/diagnostic",
        { textDocument },
      );
    await client.sendNotification("textDocument/didChange", {
      textDocument: { uri, version: 2 },
      contentChanges: [{ text: "// 🎮\r\ndefine character { health" }],
    });
    const start = { line: 1, character: 25 };
    expect((await diagnostics()).items).toMatchObject([
      { source: "gts", range: { start, end: start } },
    ]);
    await client.sendNotification("textDocument/didChange", {
      textDocument: { uri, version: 3 },
      contentChanges: [{ range: { start, end: start }, text: " 10; };" }],
    });
    const fixed = await diagnostics();
    expect(fixed.items).toMatchObject(
      combined ? [{ source: "ts", code: 2345 }] : [],
    );
    expect(
      await client.sendRequest("textDocument/codeLens", { textDocument }),
    ).toEqual([]);
    await client.sendNotification("textDocument/didClose", { textDocument });
    await client.sendRequest("shutdown");
    await client.sendNotification("exit");
    expect(await exit).toEqual([0, null]);
  },
);
