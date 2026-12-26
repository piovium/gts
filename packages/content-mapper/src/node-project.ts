import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { resolveGtsConfigSync, type GtsConfig } from "@gi-tcg/gts-transpiler";
import type { OpenProjectParams } from "@gytx-ai-slops/ts-browser-content-mapper";
import type { Project } from "./connection.ts";

// Snapshot nested and ancestor manifests once per project. Use the same bytes
// for the identity and for resolution, including missing ancestor manifests.
export function openNodeProject(
  { configFileName }: OpenProjectParams,
  options: GtsConfig,
): Project {
  const packages = new Map<string, string>();
  function add(directory: string) {
    const file = path.join(directory, "package.json");
    if (packages.has(file)) return;
    try {
      packages.set(file, readFileSync(file, "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      packages.set(file, "");
    }
  }
  function visit(directory: string): boolean {
    let containsGts = false;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".gts")) containsGts = true;
      if (entry.isFile() && entry.name === "package.json") add(directory);
      if (
        entry.isDirectory() &&
        !entry.name.startsWith(".") &&
        entry.name !== "node_modules"
      ) {
        if (visit(path.join(directory, entry.name))) containsGts = true;
      }
    }
    // A new manifest anywhere between a source and the root can change
    // resolution, even if there is no package in that directory yet.
    if (containsGts) add(directory);
    return containsGts;
  }
  if (
    configFileName &&
    !(options.providerImportSource && options.runtimeImportSource)
  ) {
    const root = path.dirname(configFileName);
    for (let dir = root; ; dir = path.dirname(dir)) {
      add(dir);
      if (path.dirname(dir) === dir) break;
    }
    if (path.dirname(root) !== root) visit(root);
  }
  const watchedFiles = [...packages.keys()].sort();
  const configIdentity = createHash("sha256")
    .update(
      JSON.stringify([
        options.providerImportSource,
        options.runtimeImportSource,
      ]),
    )
    .update(
      JSON.stringify(watchedFiles.map((file) => [file, packages.get(file)])),
    )
    .digest("hex");
  const configs = new Map<string, GtsConfig>();
  return {
    configIdentity,
    watchedFiles,
    configFor(fileName) {
      const dir = path.dirname(fileName);
      const existing = configs.get(dir);
      if (existing) return existing;
      const config = resolveGtsConfigSync(fileName, options, {
        pathModule: path,
        readFileFn: (file) => packages.get(file) ?? "",
      });
      configs.set(dir, config);
      return config;
    },
  };
}
