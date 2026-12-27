import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: {
    include: ["tsgo-browser-languageserver"],
  },
  worker: { format: "es" },
});
