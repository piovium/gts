import { readFileSync } from "node:fs";
import { test, expect, vi } from "vitest";
import type {
  CompletionList,
  CompletionItem,
  FullDocumentDiagnosticReport,
  InitializeResult,
  Range,
  SemanticTokens,
  SignatureHelp,
} from "vscode-languageclient/browser.js";
import { sourceFiles } from "../src/workspace.ts";

test("the two Workers expose independent LSP features without Monaco", async ({
  onTestFinished,
}) => {
  const wasm = readFileSync(
    new URL(
      import.meta.resolve("@gytx-ai-slops/ts-browser-content-mapper/tsc.wasm"),
    ),
  );
  vi.stubGlobal("fetch", async () => new Response(wasm));
  onTestFinished(() => void vi.unstubAllGlobals());

  function createWorker() {
    const worker = {
      onmessage: (_event: { data: unknown }) => {},
      addEventListener() {},
      postMessage,
    };
    vi.stubGlobal("self", worker);
    let id = 0;
    interface Reply {
      method?: string;
      id?: number;
      result?: unknown;
      error?: unknown;
    }
    const pending = new Map<number, (reply: Reply) => void>();
    function send(message: object) {
      worker.onmessage({ data: { jsonrpc: "2.0", ...message } });
    }
    function request<T>(method: string, params?: object) {
      return new Promise<T>((resolve, reject) => {
        pending.set(++id, (reply) =>
          reply.error ? reject(reply.error) : resolve(reply.result as T),
        );
        send({ method, params, id });
      });
    }
    async function postMessage(message: Reply) {
      if (message.id == null) return;
      if (message.method) {
        const result =
          message.method === "gamingTs/typescriptApiConnection"
            ? await connect()
            : null;
        queueMicrotask(() => send({ id: message.id, result }));
        return;
      }
      pending.get(message.id)?.(message);
      pending.delete(message.id);
    }
    return { send, request };
  }
  const dsl = createWorker();
  await import("../src/ls-workers/gts.worker.ts");
  const ts = createWorker();
  await import("../src/ls-workers/ts.worker.ts");
  const connect = vi.fn(() =>
    ts.request<{ pipe: string }>("typescript/initializeAPIConnection"),
  );
  const init = {
    processId: null,
    rootUri: "file:///workspace",
    initializationOptions: { runExternalCode: true },
    capabilities: {
      textDocument: {
        codeLens: {},
        diagnostic: {},
        signatureHelp: {},
        completion: {},
        semanticTokens: {
          requests: { full: true },
          tokenTypes: ["method", "variable", "string"],
          tokenModifiers: ["declaration"],
          formats: ["relative"],
        },
      },
    },
  };
  const native = await ts.request<InitializeResult>("initialize", init);
  const { capabilities } = await dsl.request<InitializeResult>(
    "initialize",
    init,
  );
  function send(message: object) {
    ts.send(message);
    dsl.send(message);
  }
  send({ method: "initialized", params: {} });
  const path = "/workspace/example.gts";
  const text = sourceFiles[path];
  const textDocument = { uri: "file://" + path };
  send({
    method: "textDocument/didOpen",
    params: {
      textDocument: {
        ...textDocument,
        languageId: "gaming-ts",
        text,
        version: 1,
      },
    },
  });
  onTestFinished(async () => {
    await dsl.request("shutdown");
    await ts.request("shutdown");
    send({ method: "exit" });
  });

  expect(capabilities.semanticTokensProvider).toBeUndefined();
  const attributeRanges = () =>
    dsl.request<{ attributes: Range[]; unquotedStringLiterals: Range[] }>(
      "gamingTs/attributeRanges",
      { textDocument },
    );
  const lines = text.split("\n");
  const health = lines.findIndex((line) => line.includes("health 10;"));
  const character = lines[health].indexOf("health");
  const { attributes, unquotedStringLiterals } = await attributeRanges();
  expect(attributes).toContainEqual({
    start: { line: health, character },
    end: { line: health, character: character + 6 },
  });
  const values = unquotedStringLiterals.map(({ start, end }) =>
    lines[start.line].slice(start.character, end.character),
  );
  expect(values).toEqual(
    expect.arrayContaining(["hydro", "catalyst", "mondstadt"]),
  );
  expect(values).not.toContain("WhisperOfWater");
  expect(connect).not.toHaveBeenCalled();
  const nativeLegend = native.capabilities.semanticTokensProvider!.legend;
  const tokens = await ts.request<SemanticTokens>(
    "textDocument/semanticTokens/full",
    { textDocument },
  );
  expect(
    tokens.data.some(
      (n, i) => i % 5 === 3 && nativeLegend.tokenTypes[n] === "variable",
    ),
  ).toBe(true);
  const lenses = await dsl.request("textDocument/codeLens", { textDocument });
  expect(lenses).toContainEqual(
    expect.objectContaining({ command: { title: "~action", command: "" } }),
  );

  let version = 1;
  function insert(line: number, character: number, text: string) {
    const start = { line, character };
    send({
      method: "textDocument/didChange",
      params: {
        textDocument: { ...textDocument, version: ++version },
        contentChanges: [{ range: { start, end: start }, text }],
      },
    });
    return { line, character: character + 1 };
  }
  const signature = await dsl.request<SignatureHelp>(
    "textDocument/signatureHelp",
    {
      textDocument,
      position: insert(health, character + 6, " "),
      context: { triggerKind: 2, triggerCharacter: " ", isRetrigger: false },
    },
  );
  expect(signature.signatures[0].label).toContain("health(value: number)");
  const action = lines.findIndex((line) =>
    line.includes("const a = :getVariable"),
  );
  const list = await dsl.request<CompletionList | CompletionItem[]>(
    "textDocument/completion",
    {
      textDocument,
      position: insert(action + 1, 0, ":\n"),
      context: { triggerKind: 2, triggerCharacter: ":" },
    },
  );
  const labels = (Array.isArray(list) ? list : list.items).map(
    ({ label }) => label,
  );
  expect(labels).toContain("damage");
  expect(labels).not.toContain("~action");
  send({
    method: "textDocument/didChange",
    params: {
      textDocument: { ...textDocument, version: ++version },
      contentChanges: [{ text: "define character { health" }],
    },
  });
  expect(await attributeRanges()).toEqual({
    attributes: [],
    unquotedStringLiterals: [],
  });
  const diagnostics = await Promise.all(
    [ts, dsl].map(({ request }) =>
      request<FullDocumentDiagnosticReport>("textDocument/diagnostic", {
        textDocument,
      }),
    ),
  );
  expect(diagnostics.flatMap(({ items }) => items)).toMatchObject([
    { source: "gts", code: 1 },
  ]);
  expect(connect).toHaveBeenCalledTimes(1);
});
