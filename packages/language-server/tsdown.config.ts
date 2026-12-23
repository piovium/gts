import type { UserConfig } from "tsdown";

export default [
  {
    entry: "src/node.ts",
    platform: "node",
    fixedExtension: false,
  },
  {
    entry: "src/browser.ts",
    platform: "browser",
    fixedExtension: false,
  },
] satisfies UserConfig[];
