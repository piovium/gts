import {
  createConnection,
  createServer,
  createSimpleProject,
  type CompletionItem,
  type CompletionList,
  type FullDocumentDiagnosticReport,
  type SignatureHelp,
  type TextDocumentIdentifier,
  type Position,
} from "@volar/language-server/browser.js";
import { createGtsService, type TypeScriptQueries } from "./plugin.ts";

const connection = createConnection();
const server = createServer(connection);

// WASM cannot open a native SDK socket. The workers exchange queries
// over a private channel, separate from the editor's LSP.
let channel: ReturnType<typeof openChannel> | undefined;
let nextId = 0;
async function openChannel() {
  const info = await connection
    .sendRequest<{ pipe: string } | null>("gamingTs/typescriptApiConnection")
    .catch(() => null);
  if (info) return new BroadcastChannel(info.pipe);
}
async function getPort() {
  const current = (channel ??= openChannel());
  const port = await current;
  if (!port) {
    if (current === channel) {
      channel = undefined;
    }
    return;
  }
  return port;
}

async function query<T>(
  method: string,
  params: { textDocument: TextDocumentIdentifier; position?: Position },
) {
  const port = await getPort();
  if (!port) {
    return;
  }
  const id = ++nextId;
  return new Promise<T | undefined>((resolve) => {
    const finish = (result?: T) => {
      clearTimeout(timeout);
      port.removeEventListener("message", receive);
      resolve(result);
    };
    const receive = ({ data }: MessageEvent) => {
      if (data.id === id) finish(data.result);
    };
    const timeout = setTimeout(finish, 5000);
    port.addEventListener("message", receive);
    port.postMessage({ id, method, params });
  });
}

const queries: TypeScriptQueries = {
  async connect() {
    await getPort();
  },
  async completions({ uri }, position) {
    const result = await query<CompletionList | CompletionItem[]>(
      "textDocument/completion",
      { textDocument: { uri }, position },
    );
    return Array.isArray(result)
      ? { isIncomplete: false, items: result }
      : result;
  },
  signatureHelp({ uri }, position) {
    return query<SignatureHelp>("textDocument/signatureHelp", {
      textDocument: { uri },
      position,
    });
  },
  async reportsDiagnostic({ uri }, diagnostic) {
    const report = await query<FullDocumentDiagnosticReport>(
      "textDocument/diagnostic",
      {
        textDocument: { uri },
      },
    );
    return report?.items?.some(
      (d) =>
        d.source === diagnostic.source &&
        d.code === diagnostic.code &&
        d.message === diagnostic.message,
    );
  },
  async dispose() {
    (await channel)?.close();
  },
};

connection.onInitialize((params) =>
  server.initialize(params, createSimpleProject([]), [
    createGtsService(queries),
  ]),
);
connection.onInitialized(() => server.initialized());
connection.onShutdown(async () => {
  server.shutdown();
  await queries.dispose();
});
connection.listen();
