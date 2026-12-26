import {
  parse,
  parseLoose,
  type ParseLooseOptions,
  type ParseOptions,
} from "./parse/index.ts";
import { transform, type TranspileResult } from "./transform/index.ts";
import { transformProjection } from "./projection/index.ts";
import type { Projection, ProjectionOptions } from "./projection/types.ts";
export {
  toTypeScriptMappings,
  type TypeScriptMapping,
} from "./projection/typescript.ts";
export type {
  Projection,
  ProjectionDecoration,
  ProjectionSegment,
} from "./projection/types.ts";
import type { TranspileOption } from "./transform/gts.ts";
export { GtsTranspilerError } from "./error.ts";
export type { AST } from "./types.ts";

export function transpile(
  source: string,
  filename: string,
  option: TranspileOption,
): TranspileResult {
  const ast = parse(source);
  return transform(ast, option, {
    content: source,
    filename,
  });
}

export function projectGts(
  source: string,
  filename: string,
  option: ProjectionOptions,
): Projection {
  const ast = parseLoose(source, { recordCallLParens: true });
  return transformProjection(ast, option, { content: source, filename });
}

export { parse, parseLoose };
export type {
  ParseOptions as GtsParseOptions,
  ParseLooseOptions as GtsParseLooseOptions,
  TranspileOption,
  TranspileResult,
  ProjectionOptions,
};
export {
  resolveGtsConfig,
  resolveGtsConfigSync,
  type GtsConfig,
  type ResolveGtsConfigAsyncOptions,
  type ResolveGtsConfigSyncOptions,
  type PathModule,
} from "./config.ts";
export { isGtsShortcutArgumentStartingConciseBody } from "./utils/index.ts";
