import { createLanguageServer } from "@gytx-ai-slops/ts-browser-content-mapper";
import wasm from "@gytx-ai-slops/ts-browser-content-mapper/tsc.wasm?url";
import mapper from "@gi-tcg/gts-content-mapper/browser";
import { workspaceFiles } from "./workspace.ts";

self.onmessage = async ({ ports: [control] }) => {
  const fail = (error: unknown) =>
    control.postMessage({ error: String(error) });
  try {
    const server = await createLanguageServer({
      wasm,
      files: workspaceFiles(mapper),
      mappers: [mapper],
      postMessage: (message) => self.postMessage(message),
      onMapperError: (name, method, error) =>
        console.error(name, method, error),
      onError: fail,
    });
    self.onmessage = ({ data }) => server.send(data);
    control.onmessage = ({ data, ports: [reply] }) => {
      if (!reply) return server.updateFiles(data);
      try {
        reply.postMessage({ pipe: server.initializeAPIConnection() });
      } catch (error) {
        console.error(error);
        reply.postMessage(null);
      } finally {
        reply.close();
      }
    };
    control.postMessage({ ready: true });
  } catch (error) {
    fail(error);
  }
};
