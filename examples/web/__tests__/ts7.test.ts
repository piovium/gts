import { readFileSync } from "node:fs";
import { test, expect, vi } from "vitest";
import type {
  CompletionList,
  CompletionItem,
  FullDocumentDiagnosticReport,
  InitializeResult,
  SemanticTokens,
  SignatureHelp,
} from "vscode-languageclient/browser.js";
import { requestApiConnection } from "../src/api-connection.ts";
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
  onTestFinished(() => vi.unstubAllGlobals());

  const { port1, port2 } = new MessageChannel();
  onTestFinished(() => {
    port1.close();
    port2.close();
  });
  const connect = vi.fn(() => requestApiConnection(port1));
  function createWorker() {
    const worker = {
      onmessage: (_event: { data?: unknown; ports?: unknown[] }) => {},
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
    return { worker, send, request };
  }
  const dsl = createWorker();
  await import("../src/server.worker.ts");
  const ts = createWorker();
  await import("../src/ts7.worker.ts");
  const ready = new Promise((resolve) => {
    port1.onmessage = ({ data }) => resolve(data);
  });
  await ts.worker.onmessage({ ports: [port2] });
  expect(await ready).toEqual({ ready: true });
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

  const { data } = await dsl.request<SemanticTokens>(
    "textDocument/semanticTokens/full",
    { textDocument },
  );
  const { legend } = capabilities.semanticTokensProvider!;
  const gts = 1 << legend.tokenModifiers.indexOf("gtsAttribute");
  expect(data.some((n: number, i: number) => i % 5 === 4 && n & gts)).toBe(
    true,
  );
  const nativeLegend = native.capabilities.semanticTokensProvider!.legend;
  expect(nativeLegend.tokenModifiers).not.toContain("gtsAttribute");
  expect(legend.tokenTypes).not.toContain("variable");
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
  const lines = text.split("\n");
  const health = lines.findIndex((line) => line.includes("health 10;"));
  const signature = await dsl.request<SignatureHelp>(
    "textDocument/signatureHelp",
    {
      textDocument,
      position: insert(health, lines[health].indexOf("health") + 6, " "),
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
