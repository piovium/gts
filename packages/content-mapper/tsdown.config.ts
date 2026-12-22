import type { UserConfig } from "tsdown";

export default {
  entry: ["src/browser.ts", "src/mapper.ts"],
  platform: "node",
  fixedExtension: false,
  dts: true,
  deps: { neverBundle: ["@gytx-ai-slops/ts-browser-content-mapper"] },
} satisfies UserConfig;
