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
  CodeAction,
  CodeLens,
  CompletionList,
  SignatureHelp,
  FullDocumentDiagnosticReport,
  InitializeResult,
  RegistrationParams,
  SemanticTokens,
  SemanticTokensRegistrationOptions,
} from "@volar/language-server";
import { test, expect, onTestFinished } from "vitest";

const root = join(import.meta.dirname, "../../..");
const bin = join(root, "packages/language-server/bin/gts-language-server.js");
const packageJsonPath = createRequire(import.meta.url).resolve(
  "typescript/package.json",
);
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
  const provider = join(root, "examples/provider/dist");
  copyFileSync(join(provider, "vm.d.ts"), join(dir, "vm.d.ts"));
  copyFileSync(join(provider, "runtime.d.ts"), join(dir, "vm-runtime.d.ts"));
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
            runtimeImportSource: "./vm-runtime",
          },
        },
      ],
      include: ["*.gts", "*.ts"],
    }),
  );
}

function launch(dir: string, entry: string, ...args: string[]) {
  const child = spawn(process.execPath, [entry, ...args, "--stdio"], {
    cwd: dir,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exit = once(child, "exit");
  const rpc = createMessageConnection(child.stdout, child.stdin);
  onTestFinished(() => {
    rpc.dispose();
    if (child.exitCode === null) child.kill();
  });
  rpc.onRequest((method, params) =>
    method === "workspace/configuration"
      ? (params as { items: unknown[] }).items.map(() => null)
      : null,
  );
  rpc.listen();
  return { rpc, exit };
}

async function startTs(dir: string, uri: string, text: string) {
  const rootUri = pathToFileURL(dir).href;
  const { rpc, exit } = launch(
    dir,
    join(dirname(packageJsonPath), "bin/tsc"),
    "--lsp",
  );
  await rpc.sendRequest("initialize", {
    processId: process.pid,
    rootUri,
    workspaceFolders: [{ uri: rootUri, name: "test" }],
    initializationOptions: { runExternalCode: true },
    capabilities: {
      textDocument: { diagnostic: {}, completion: {}, codeAction: {} },
    },
  });
  await rpc.sendNotification("initialized", {});
  await rpc.sendNotification("textDocument/didOpen", {
    textDocument: { uri, text, languageId: "gaming-ts", version: 1 },
  });
  await rpc.sendRequest("textDocument/hover", {
    textDocument: { uri },
    position: { line: 4, character: 3 },
  });
  return Object.assign(rpc, {
    async shutdown() {
      await rpc.sendRequest("shutdown");
      await rpc.sendNotification("exit");
      // Windows holds the fixture's working directory until TS exits.
      await exit;
    },
  });
}

test("TS auto-imports TS exports and GTS bindings into a GTS document", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gts-imports-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  installFixture(dir);
  // ./vm, ./vm-runtime and ./z-stats would be sorted. The next import
  // (./cards.gts) must still be appended after the user's ./z-stats.
  writeFileSync(join(dir, "z-stats.ts"), "export const MaxHealth = 10;");
  writeFileSync(
    join(dir, "cards.gts"),
    "define character { id 1201 as Barbara; health 10; energy 3; };",
  );
  const file = join(dir, "a.gts");
  const uri = pathToFileURL(file).href;
  const textDocument = { uri };
  const content = [
    "#!/usr/bin/env node",
    "// License 🎮",
    "",
    "define character { id 1202 as Other; health MaxHealth; energy 2; };",
    "export const card = Barbara;",
  ].join("\r\n");
  writeFileSync(file, content);
  const ts = await startTs(dir, uri, content);
  const diagnostics = async () =>
    (
      await ts.sendRequest<FullDocumentDiagnosticReport>(
        "textDocument/diagnostic",
        { textDocument },
      )
    ).items;
  let version = 1;
  for (const { name, from, line } of [
    { name: "MaxHealth", from: "./z-stats", line: 2 },
    { name: "Barbara", from: "./cards.gts", line: 3 },
  ]) {
    const missing = (await diagnostics()).find(
      (d) => d.code === 2304 && d.message.includes(name),
    )!;

    const list = await ts.sendRequest<CompletionList>(
      "textDocument/completion",
      {
        textDocument,
        position: missing.range.end,
        context: { triggerKind: 1 },
      },
    );
    const edits = list.items.find(
      (item) => item.label === name,
    )?.additionalTextEdits;

    const start = { line, character: 0 };
    expect(edits).toEqual([
      {
        range: { start, end: start },
        newText: expect.stringContaining(`import { ${name} } from "${from}"`),
      },
    ]);
    const actions = await ts.sendRequest<CodeAction[]>(
      "textDocument/codeAction",
      {
        textDocument,
        range: missing.range,
        context: { diagnostics: [missing], only: ["quickfix"] },
      },
    );
    expect(actions.map((action) => action.edit?.changes?.[uri])).toContainEqual(
      edits,
    );
    await ts.sendNotification("textDocument/didChange", {
      textDocument: { uri, version: ++version },
      contentChanges: edits!.map(({ range, newText }) => ({
        range,
        text: newText,
      })),
    });
  }
  expect(await diagnostics()).toEqual([]);
  await ts.shutdown();
});

test.for([
  { withTs: false, dynamic: false },
  { withTs: false, dynamic: true },
  { withTs: true, dynamic: false },
  { withTs: true, dynamic: true },
])(
  "independent Volar server (TS API: $withTs, dynamic tokens: $dynamic)",
  async ({ withTs, dynamic }) => {
    const dir = mkdtempSync(join(tmpdir(), "gts-lsp-"));
    if (withTs) installFixture(dir);
    const file = join(dir, "a.gts");
    writeFileSync(file, text);
    const uri = pathToFileURL(file).href;
    const textDocument = { uri };
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    const { rpc: client, exit } = launch(dir, bin);
    const rootUri = pathToFileURL(dir).href;
    let ts = withTs ? await startTs(dir, uri, text) : undefined;
    let connections = 0;
    const events: string[] = [];
    const registered =
      Promise.withResolvers<SemanticTokensRegistrationOptions>();
    client.onRequest(
      "client/registerCapability",
      ({ registrations }: RegistrationParams) => {
        for (const registration of registrations) {
          if (registration.method === "textDocument/semanticTokens") {
            events.push("tokens");
            registered.resolve(registration.registerOptions);
          }
        }
        return null;
      },
    );
    client.onRequest("gamingTs/typescriptApiConnection", async () => {
      if (!ts) {
        events.push("no TS");
        return null;
      }
      connections++;
      const { pipe } = await ts.sendRequest<{ pipe: string }>(
        "custom/initializeAPISession",
        {},
      );
      events.push("TS ready");
      return { pipe, packageJsonPath };
    });
    const { capabilities } = await client.sendRequest<InitializeResult>(
      "initialize",
      {
        processId: process.pid,
        rootUri,
        capabilities: {
          workspace: { diagnostics: { refreshSupport: true } },
          textDocument: {
            diagnostic: {},
            signatureHelp: {},
            completion: {},
            codeLens: {},
            semanticTokens: {
              dynamicRegistration: dynamic,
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
    if (dynamic) expect(capabilities.semanticTokensProvider).toBeUndefined();
    const provider = dynamic
      ? await registered.promise
      : capabilities.semanticTokensProvider!;
    expect(events).toEqual(
      dynamic ? [withTs ? "TS ready" : "no TS", "tokens"] : [],
    );
    expect(provider).toMatchObject({ full: true, range: true });
    const { legend } = provider;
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
    expect(legend.tokenTypes).not.toContain("variable");
    expect(capabilities.hoverProvider).toBeUndefined();
    expect(capabilities.completionProvider?.triggerCharacters).toContain(":");
    expect(capabilities.signatureHelpProvider?.triggerCharacters).toContain(
      " ",
    );
    expect(connections).toBe(dynamic && withTs ? 1 : 0);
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
    if (ts) {
      const signature = () =>
        client.sendRequest<SignatureHelp>("textDocument/signatureHelp", {
          textDocument,
          position: { line: 4, character: 9 },
          context: {
            triggerKind: 2,
            triggerCharacter: " ",
            isRetrigger: false,
          },
        });
      expect((await signature())?.signatures[0].label).toContain(
        "health(value: number)",
      );
      expect(connections).toBe(1);
      await ts.shutdown();
      ts = await startTs(dir, uri, text);
      expect((await signature())?.signatures[0].label).toContain(
        "health(value: number)",
      );
      expect(connections).toBe(2);
    }
    let version = 1;
    async function change(text: string) {
      const data = {
        textDocument: { uri, version: ++version },
        contentChanges: [{ text }],
      };
      await ts?.sendNotification("textDocument/didChange", data);
      await client.sendNotification("textDocument/didChange", data);
      return ts?.sendRequest<FullDocumentDiagnosticReport>(
        "textDocument/diagnostic",
        { textDocument },
      );
    }
    if (ts) {
      await change(
        'define skill { id 12011 as private WhisperOfWater; variable foo, 2; const a = :getVariable("foo");\n:\n};',
      );
      const list = await client.sendRequest<CompletionList>(
        "textDocument/completion",
        {
          textDocument,
          position: { line: 1, character: 1 },
          context: { triggerKind: 2, triggerCharacter: ":" },
        },
      );
      const labels = list.items.map((item) => item.label);
      expect(labels).toContain("damage");
      expect(labels).not.toContain("~action");
      // Manual completion goes directly to TS, including after whitespace.
      await change("define skill { id 12011;\n:  \t\n};");
      for (const character of [1, 2, 3, 4]) {
        const members = await ts.sendRequest<CompletionList>(
          "textDocument/completion",
          {
            textDocument,
            position: { line: 1, character },
            context: { triggerKind: 1 },
          },
        );
        expect(members.items.map((item) => item.label)).toContain("damage");
      }
      expect(connections).toBe(2);
    }
    const error = await change("// 🎮\r\ndefine character { health");
    const start = { line: 1, character: 25 };
    const local = await diagnostics();
    expect([...(error?.items ?? []), ...local.items]).toMatchObject([
      { source: "gts", range: { start, end: start } },
    ]);
    const fixed = await change("// 🎮\r\ndefine character { health 10; };");
    expect((await diagnostics()).items).toEqual([]);
    if (ts) expect(fixed?.items).toMatchObject([{ source: "ts", code: 2345 }]);
    expect(
      await client.sendRequest("textDocument/codeLens", { textDocument }),
    ).toEqual([]);
    await client.sendNotification("textDocument/didClose", { textDocument });
    await client.sendRequest("shutdown");
    await client.sendNotification("exit");
    await ts?.shutdown();
    expect(await exit).toEqual([0, null]);
  },
);
