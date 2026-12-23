import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: {
    include: ["@gytx-ai-slops/ts-browser-content-mapper"],
  },
  worker: { format: "es" },
  resolve: { conditions: ["import", "default"] },
});
