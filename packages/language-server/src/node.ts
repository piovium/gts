import { realpath } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import {
  type Connection,
  createConnection,
  createServer,
  createSimpleProject,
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
