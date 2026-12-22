import type { UserConfig } from "tsdown";

export default [
  {
    entry: [
      "src/node.ts",
      "src/ts7-node.ts",
      "src/dsl.ts",
      "src/ts7.ts",
      "src/completion.ts",
    ],
    platform: "node",
    fixedExtension: false,
    dts: true,
  },
  {
    entry: "src/browser.ts",
    platform: "browser",
    fixedExtension: false,
    dts: true,
  },
] satisfies UserConfig[];
