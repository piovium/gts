import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { gtsDocsPlugin } from "./scripts/vite-plugin-docs.ts";

export default defineConfig({
  base: process.env.DOCS_BASE || "/",
  server: {
    port: 3000,
  },
  plugins: [gtsDocsPlugin(), tailwindcss(), react()],
  resolve: {
    conditions: ["import", "default"],
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "node:path": "path-browserify-esm",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("@gi-tcg/gts-transpiler") ||
            id.includes("acorn") ||
            id.includes("esrap") ||
            id.includes("espolar") ||
            id.includes("zimmerframe") ||
            id.includes("magic-string")
          ) {
            return "gts-transpiler";
          }
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) {
            return "react-vendor";
          }
          return undefined;
        },
      },
    },
  },
});
