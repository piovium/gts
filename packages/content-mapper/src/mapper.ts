import { createMessageConnection } from "vscode-jsonrpc/node.js";
import { createConnection } from "./connection.ts";
import { openProject } from "./project.ts";

const mapper = createConnection(openProject);
const rpc = createMessageConnection(process.stdin, process.stdout);
rpc.onRequest("initialize", mapper.initialize);
rpc.onRequest("openProject", mapper.openProject);
rpc.onRequest("transform", mapper.transform);
rpc.onRequest("closeProject", mapper.closeProject);
rpc.listen();
