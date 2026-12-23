import {
  createConnection,
  createServer,
  createSimpleProject,
  type SemanticTokensOptions,
  SemanticTokensRegistrationType,
} from "@volar/language-server/node.js";
import { createGtsService } from "./plugin.ts";
import { createTypeScriptQueries } from "./typescript.ts";

const connection = createConnection();
const server = createServer(connection);
const queries = createTypeScriptQueries(connection);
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
