import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import {
  StreamMessageReader,
  StreamMessageWriter,
} from "vscode-jsonrpc/node.js";
import { createTs7Bridge } from "./ts7.ts";

const require = createRequire(import.meta.url);
const manifest = require.resolve("typescript/package.json", {
  paths: [process.cwd()],
});
const { version, bin } = require(manifest);
const [major, minor] = version.split(".").map(Number);
if (major < 7 || (major === 7 && minor < 1)) {
  throw new Error(
    `GamingTS --ts7 requires TypeScript >= 7.1 in the working directory. Found ${version}.`,
  );
}

// Pass initializationOptions.runExternalCode through unchanged. Permission to
// execute the configured content mapper belongs to the editor / user.
const child = spawn(
  process.execPath,
  [path.resolve(path.dirname(manifest), bin.tsc), "--lsp", "--stdio"],
  { stdio: ["pipe", "pipe", "inherit"] },
);
const client = new StreamMessageWriter(process.stdout);
const compiler = new StreamMessageWriter(child.stdin);
const bridge = createTs7Bridge(
  (message) => void compiler.write(message).catch(fail),
  (message) => void client.write(message).catch(fail),
);
const input = new StreamMessageReader(process.stdin);
const output = new StreamMessageReader(child.stdout);
let shutdown = false;

function fail(error: Error) {
  console.error(error);
  process.exitCode = 1;
  child.kill();
}

input.listen((message) => {
  if ("method" in message) {
    if (message.method === "shutdown") shutdown = true;
    if (message.method === "exit") {
      // TS 7.1.2 reports "context canceled" for exit. EOF after shutdown
      // lets the native process close its content mappers normally.
      if (!shutdown) process.exitCode = 1;
      child.stdin.end();
      return;
    }
  }
  bridge.fromClient(message);
});
output.listen(bridge.fromServer);
input.onError(fail);
output.onError(fail);
input.onClose(() => child.stdin.end());
child.on("error", fail);
child.on("close", (code) => {
  bridge.dispose();
  input.dispose();
  output.dispose();
  process.stdin.pause();
  if (!shutdown || code !== 0) process.exitCode = code || 1;
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => child.kill(signal));
}
