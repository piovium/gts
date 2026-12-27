import type { Program } from "estree";
import { eraseTs } from "./erase_ts.ts";
import type { SourceMap } from "magic-string";
import { gtsToTs, type TranspileOption } from "./gts.ts";
import { printJs } from "./printer.ts";

export interface TranspileResult {
  code: string;
  sourceMap: SourceMap;
}

export interface SourceInfo {
  content?: string;
  filename?: string;
}

export function transform(
  ast: Program,
  option: TranspileOption = {},
  sourceInfo: SourceInfo = {},
): TranspileResult {
  const ts = gtsToTs(ast, option);
  return printJs(eraseTs(ts), sourceInfo);
}
