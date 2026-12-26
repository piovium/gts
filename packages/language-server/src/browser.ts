import { connectAPI } from "@gytx-ai-slops/ts-browser-content-mapper";
import * as ast from "typescript/ast";
import {
  createConnection,
  createServer,
  createSimpleProject,
} from "@volar/language-server/browser.js";
import { createGtsService } from "./plugin.ts";
import { createTypeScriptQueries } from "./typescript.ts";

const connection = createConnection();
const server = createServer(connection);
const queries = createTypeScriptQueries(connection, async (connection) => {
  const info = await connection.sendRequest<{ pipe: string } | null>(
    "gamingTs/typescriptApiConnection",
  );
  if (info) {
    return { api: connectAPI(info.pipe), ast };
  }
});

connection.onInitialize((params) =>
  server.initialize(params, createSimpleProject([]), [
    createGtsService(connection, queries),
  ]),
);
connection.onInitialized(() => server.initialized());
connection.onShutdown(async () => {
  server.shutdown();
  await queries.dispose();
});
connection.listen();
