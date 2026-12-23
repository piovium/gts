import {
  createConnection,
  createServer,
  createSimpleProject,
} from "@volar/language-server/node.js";
import { createGtsService } from "./plugin.ts";
import { createTypeScriptQueries } from "./typescript.ts";

const connection = createConnection();
const server = createServer(connection);
const queries = createTypeScriptQueries(connection);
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
