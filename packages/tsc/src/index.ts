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
if (major >= 7) {
  if (major === 7 && minor === 0) {
    console.error(
      "GamingTS requires TypeScript 7.1 or later for content mappers.",
    );
    process.exitCode = 1;
  } else {
    // Never grant permission to execute workspace code on the user's behalf.
    const result = spawnSync(
      process.execPath,
      [path.resolve(path.dirname(manifest), bin.tsc), ...args],
      { stdio: "inherit" },
    );
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
} else {
  const { runTsc } = await import("@volar/typescript/lib/quickstart/runTsc.js");
  const { createGtsLanguagePlugin } =
    await import("@gi-tcg/gts-language-plugin");
  const tscPath = path.join(path.dirname(manifest), "lib/tsc.js");
  runTsc(tscPath, [".gts"], (ts) => ({
    languagePlugins: [
      createGtsLanguagePlugin(ts, { pathModule: path, typeCheckingOnly: true }),
    ],
  }));
}
