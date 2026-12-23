import { realpath } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import {
  type Connection,
  createConnection,
  createServer,
  createSimpleProject,
  type SemanticTokensOptions,
  SemanticTokensRegistrationType,
} from "@volar/language-server/node.js";
import { createGtsService } from "./plugin.ts";
import { createTypeScriptQueries } from "./typescript.ts";

interface TypeScriptApiConnection {
  pipe: string;
  packageJsonPath: string;
}

async function connect(connection: Connection) {
  const info = await connection.sendRequest<TypeScriptApiConnection | null>(
    "gamingTs/typescriptApiConnection",
  );
  if (!info) return;
  // The wire format and AST belong to the running server's SDK.
  const manifest = await realpath(info.packageJsonPath);
  const require = createRequire(manifest);
  const { name } = require(manifest);
  const load = (subpath: "async" | "ast") =>
    import(pathToFileURL(require.resolve(`${name}/${subpath}`)).href);
  const { API }: typeof import("typescript/async") = await load("async");
  const ast: typeof import("typescript/ast") = await load("ast");
  const api = await API.fromLSPConnection({ pipe: info.pipe });
  return { api, ast };
}

const connection = createConnection();
const server = createServer(connection);
const queries = createTypeScriptQueries(connection, connect);
let tokens: SemanticTokensOptions | undefined;
connection.onInitialize((params) => {
  const result = server.initialize(params, createSimpleProject([]), [
    createGtsService(queries),
  ]);
  if (!params.capabilities.textDocument?.semanticTokens?.dynamicRegistration) {
    return result;
  }
  // Volar's handlers still read the legend from the original capabilities.
  const { semanticTokensProvider, ...capabilities } = result.capabilities;
  tokens = semanticTokensProvider;
  return { ...result, capabilities };
});
connection.onInitialized(async () => {
  server.initialized();
  if (!tokens) return;
  // Native Preview registers .gts when the content mapper becomes active.
  // VS Code prefers the last equally ranked semantic token provider.
  await queries.connect();
  await connection.client.register(SemanticTokensRegistrationType.type, {
    ...tokens,
    documentSelector: null,
  });
});
connection.onShutdown(async () => {
  server.shutdown();
  await queries.dispose();
});
connection.listen();
