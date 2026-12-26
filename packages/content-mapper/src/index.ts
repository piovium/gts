import { createConnection, type OpenProject } from "./connection.ts";
import type { ContentMapper } from "@gytx-ai-slops/ts-browser-content-mapper";
import manifest from "../package.json" with { type: "json" };

export const createMapper = (openProject?: OpenProject): ContentMapper => ({
  name: manifest.name,
  version: manifest.version,
  extensions: [".gts"],
  create: () => createConnection(openProject),
});

async function nodeMain() {
  const { createMessageConnection } = await import("vscode-jsonrpc/node.js");
  const { openNodeProject } = await import("./node-project.ts");
  const mapper = createConnection(openNodeProject);
  const rpc = createMessageConnection(process.stdin, process.stdout);
  rpc.onRequest("initialize", mapper.initialize);
  rpc.onRequest("openProject", mapper.openProject);
  rpc.onRequest("transform", mapper.transform);
  rpc.onRequest("closeProject", mapper.closeProject);
  rpc.listen();
}

// For Node.js, `import "@gi-tcg/gts-content-mapper"` launches JSON-RPC over stdio
if (globalThis.process) {
  nodeMain().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
