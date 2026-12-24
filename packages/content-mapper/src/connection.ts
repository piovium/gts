import {
  GtsTranspilerError,
  projectGts,
  type GtsConfig,
} from "@gi-tcg/gts-transpiler";
import type {
  MapperConnection,
  OpenProjectParams,
  OpenProjectResult,
  SpanMapping,
  TransformResult,
} from "@gytx-ai-slops/ts-browser-content-mapper";

export interface Project extends OpenProjectResult {
  configFor(fileName: string): GtsConfig;
}

export type OpenProject = (params: OpenProjectParams, options: GtsConfig) => Project;

// TypeScript 7.1 contentmapper.schema.json, SpanMapFeature. Formatting is
// owned by the GTS formatter. Diagnostic spans must not intercept LS queries.
const allExceptFormatting = 0xfffff & ~2048;
const features = {
  source: allExceptFormatting,
  signature: 2,
  completion: 4,
  autoImport: 1024, // CodeActions. Keep insertion points out of cursor queries.
  diagnostic: 0,
};

function transform(
  content: string,
  fileName: string,
  config: GtsConfig,
): TransformResult {
  const { text, segments } = projectGts(content, fileName, {
    ...config,
    typeCheckingOnly: false,
  });
  const mappings: SpanMapping[] = [];
  for (const [i, s] of segments.entries()) {
    mappings.push([
      s.virtualStart,
      s.virtualEnd - s.virtualStart,
      s.originalStart,
      s.originalEnd - s.originalStart,
      s.kind === "verbatim" ? 0 : 1,
      features[s.usage],
    ]);
    // TS checks that the cursor maps back exactly before collecting auto-imports.
    // In `health MaxHealth|` the generated ')' starts a gap just outside
    // the half-open verbatim span. Preserve the cursor at that boundary.
    const next = segments[i + 1];
    if (
      s.kind === "verbatim" &&
      s.usage === "source" &&
      next &&
      next.virtualStart > s.virtualEnd
    ) {
      mappings.push([
        s.virtualEnd,
        0,
        s.originalEnd,
        0,
        0,
        features.completion,
      ]);
    }
  }
  return { text, extension: ".ts", mappings };
}

function diagnostic(
  content: string,
  error: GtsTranspilerError,
): TransformResult {
  const starts = [0];
  for (const match of content.matchAll(/\r\n?|[\n\u2028\u2029]/g)) {
    starts.push(match.index + match[0].length);
  }
  const offset = ({ line, column }: { line: number; column: number }) =>
    Math.min(content.length, (starts[line - 1] ?? content.length) + column);
  const start = error.position ? offset(error.position.start) : 0;
  const end = error.position ? offset(error.position.end) : start;
  return {
    text: "",
    extension: ".ts",
    diagnostics: [
      { start, length: end - start, code: 1, messageText: error.message },
    ],
  };
}

export function createConnection(open?: OpenProject): MapperConnection {
  const projects = new Map<string, Project>();
  return {
    initialize({ positionEncodings }) {
      if (!positionEncodings.includes("utf-16")) {
        throw new Error("GamingTS requires UTF-16 positions");
      }
      return { positionEncoding: "utf-16", diagnosticSource: "gts" };
    },
    openProject(params) {
      const options: GtsConfig = {};
      const optionDiagnostics: NonNullable<
        OpenProjectResult["optionDiagnostics"]
      > = [];
      for (const [key, value] of Object.entries(params.options ?? {})) {
        if (key !== "providerImportSource" && key !== "runtimeImportSource") {
          optionDiagnostics.push({
            path: [key],
            code: 2,
            messageText: "Unknown GamingTS option",
          });
        } else if (typeof value !== "string" || !value.trim()) {
          optionDiagnostics.push({
            path: [key],
            code: 3,
            messageText: "Expected a non-empty module name",
          });
        } else {
          options[key] = value;
        }
      }
      const project = open?.(params, options) ?? { configFor: () => options };
      projects.set(params.projectHandle, project);
      const { configIdentity, watchedFiles } = project;
      return { configIdentity, watchedFiles, optionDiagnostics };
    },
    transform({ projectHandle, fileName, content }) {
      const project = projects.get(projectHandle);
      if (!project) throw new Error("Unknown GamingTS project handle");
      try {
        return transform(content, fileName, project.configFor(fileName));
      } catch (error) {
        if (error instanceof GtsTranspilerError)
          return diagnostic(content, error);
        throw error;
      }
    },
    closeProject({ projectHandle }) {
      projects.delete(projectHandle);
      return null;
    },
    dispose() {
      projects.clear();
    },
  };
}
