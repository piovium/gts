import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { statSync } from "node:fs";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const index = args.findIndex((arg) => arg === "--project" || arg === "-p");
const project = path.resolve(index >= 0 ? (args[index + 1] ?? ".") : ".");
const directory = statSync(project, { throwIfNoEntry: false })?.isFile()
  ? path.dirname(project)
  : project;
const manifest = require.resolve("typescript/package.json", {
  paths: [directory, process.cwd(), import.meta.dirname],
});
const { version, bin } = require(manifest);
const [major, minor] = version.split(".").map(Number);
if (major < 7 || (major === 7 && minor < 1)) {
  console.error(
    "GamingTS requires TypeScript 7.1 or later for content mappers.",
  );
  process.exitCode = 1;
} else {
  // Only the caller can grant permission to execute workspace code.
  const result = spawnSync(
    process.execPath,
    [path.resolve(path.dirname(manifest), bin.tsc), ...args],
    { stdio: "inherit" },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
