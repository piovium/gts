import {
  parse,
  parseLoose,
  type ParseLooseOptions,
  type ParseOptions,
} from "./parse/index.ts";
import {
  transform,
  transformForVolar,
  type TranspileResult,
} from "./transform/index.ts";
import { transformProjection } from "./transform/volar/index.ts";
import type { Projection } from "./transform/volar/projection.ts";
export type {
  Projection,
  ProjectionDecoration,
  ProjectionSegment,
} from "./transform/volar/projection.ts";
import type { TranspileOption } from "./transform/gts.ts";
import type {
  VolarMappingResult,
  VolarTranspileOption,
} from "./transform/volar/index.ts";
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
  option: VolarTranspileOption,
): Projection {
  const ast = parseLoose(source, { recordCallLParens: true });
  return transformProjection(ast, option, { content: source, filename });
}

export function transpileForVolar(
  source: string,
  filename: string,
  option: VolarTranspileOption,
): VolarMappingResult {
  const ast = parseLoose(source, {
    recordCallLParens: true,
  });
  return transformForVolar(ast, option, {
    content: source,
    filename,
  });
}

export { parse, parseLoose };
export type {
  ParseOptions as GtsParseOptions,
  ParseLooseOptions as GtsParseLooseOptions,
  TranspileOption,
  TranspileResult,
  VolarMappingResult,
  VolarTranspileOption,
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
