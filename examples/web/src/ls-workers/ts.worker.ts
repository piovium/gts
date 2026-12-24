import { createLanguageServer } from "@gytx-ai-slops/ts-browser-content-mapper";
import wasm from "@gytx-ai-slops/ts-browser-content-mapper/tsc.wasm?url";
import mapper from "@gi-tcg/gts-content-mapper/browser";
import { workspaceFiles } from "../workspace.ts";

const server = createLanguageServer({
  wasm,
  files: workspaceFiles(mapper),
  mappers: [mapper],
  enableAPI: true,
  onMapperError: (name, method, error) => console.error(name, method, error),
  postMessage: (message) => self.postMessage(message),
});
self.onmessage = async ({ data }) => (await server).send(data);
