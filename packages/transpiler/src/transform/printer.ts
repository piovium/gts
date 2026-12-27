import { DO_NOT_COMBINE, print, toSourceMap } from "espolar";
import type { Position, Program } from "estree";
import type { SourceInfo, TranspileResult } from "./index.ts";

export function printJs(js: Program, sourceInfo: SourceInfo): TranspileResult {
  const source = sourceInfo.content ?? "";
  const result = print<Position | null>(js, {
    source,
    isUntouched: () => false,
    preserveSourceGaps: false,
    combineMapping: () => DO_NOT_COMBINE,
    getMappingData: () => null,
    afterWriteNode({ range, generatedStart, context }) {
      if (!range) {
        return;
      }
      context.appendMapping({
        sourceStart: range.start,
        sourceEnd: range.start + 1,
        generatedStart,
        generatedEnd: generatedStart + 1,
      });
    },
  });
  return {
    code: result.code,
    sourceMap: toSourceMap(result, {
      source,
      sourceFile: sourceInfo.filename ?? "<stdin>",
      markUnmappedGaps: true,
    }),
  };
}
