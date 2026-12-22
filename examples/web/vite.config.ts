import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig } from "vite";

// Serve the legacy SDK from the same origin in dev and preview. Only the
// Volar worker fetches these files, including after a failed WASM startup.
const require = createRequire(import.meta.url);
const lib = dirname(require.resolve("typescript"));
const publicDir = join(import.meta.dirname, "node_modules/.tmp/public");
const sdk = join(publicDir, "ts6");
mkdirSync(sdk, { recursive: true });
for (const file of readdirSync(lib)) {
  if (file === "typescript.js" || /^lib\..*d\.ts$/.test(file)) {
    copyFileSync(join(lib, file), join(sdk, file));
  }
}

export default defineConfig({
  publicDir,
  optimizeDeps: {
    include: ["@gytx-ai-slops/ts-browser-content-mapper"],
  },
  worker: { format: "es" },
  resolve: { conditions: ["import", "default"] },
});
