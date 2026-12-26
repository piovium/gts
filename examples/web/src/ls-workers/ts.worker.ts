import { createLanguageServer } from "@gytx-ai-slops/ts-browser-content-mapper";
import wasm from "@gytx-ai-slops/ts-browser-content-mapper/tsc.wasm?url";
import { createMapper } from "@gi-tcg/gts-content-mapper";
import { workspaceFiles } from "../workspace.ts";

const mapper = createMapper();

// Forward startup failures to the client's Worker.onerror handler.
const server = createLanguageServer({
  wasm,
  files: workspaceFiles(mapper),
  mappers: [mapper],
  enableAPI: true,
  onMapperError: (name, method, error) => console.error(name, method, error),
  postMessage: (message) => self.postMessage(message),
}).catch((error) => self.reportError(error));
self.onmessage = async ({ data }) => (await server)?.send(data);
