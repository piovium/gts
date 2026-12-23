import { createLanguageServer } from "@gytx-ai-slops/ts-browser-content-mapper";
import wasm from "@gytx-ai-slops/ts-browser-content-mapper/tsc.wasm?url";
import mapper from "@gi-tcg/gts-content-mapper/browser";
import { workspaceFiles } from "./workspace.ts";

self.onmessage = async ({ ports: [control] }) => {
  const fail = (error: unknown) =>
    control.postMessage({ error: String(error) });
  // WASM has no native pipe. Reserve a separate request ID space for the
  // DSL worker's queries. Editor messages pass through unchanged.
  const pipe = crypto.randomUUID();
  const api = new BroadcastChannel(pipe);
  const prefix = pipe + "/";
  try {
    const server = await createLanguageServer({
      wasm,
      files: workspaceFiles(mapper),
      mappers: [mapper],
      postMessage(message) {
        const { id, method, result } = message as {
          id?: unknown;
          method?: string;
          result?: unknown;
        };
        if (!method && typeof id === "string" && id.startsWith(prefix)) {
          api.postMessage({ id: Number(id.slice(prefix.length)), result });
        } else {
          self.postMessage(message);
        }
      },
      onMapperError: (name, method, error) =>
        console.error(name, method, error),
      onError: fail,
    });
    api.onmessage = ({ data: { id, method, params } }) => {
      if (
        method === "textDocument/completion" ||
        method === "textDocument/diagnostic" ||
        method === "textDocument/signatureHelp"
      ) {
        server.send({ jsonrpc: "2.0", id: prefix + id, method, params });
      }
    };
    self.onmessage = ({ data }) => {
      server.send(data);
      if (data.method === "exit") api.close();
    };
    control.onmessage = ({ data }) => server.updateFiles(data);
    control.postMessage({ ready: true, pipe });
  } catch (error) {
    api.close();
    fail(error);
  }
};
