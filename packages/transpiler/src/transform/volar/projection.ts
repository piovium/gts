import { COMPLETION_ANCHOR_DATA, PROGRAM_MAPPING_DATA } from "./mappings.ts";
import type { PrintResult } from "espolar";
import type { CodeInformation } from "@volar/language-core";
import type { TypingTranspileState } from "./walker.ts";

export interface ProjectionSegment {
  virtualStart: number;
  virtualEnd: number;
  originalStart: number;
  originalEnd: number;
  kind: "verbatim" | "atom";
  usage: "source" | "signature" | "completion" | "diagnostic";
}

export interface ProjectionDecoration {
  start: number;
  end: number;
  kind: "gtsAttribute" | "literalFromId" | "directActionStub";
}

export interface Projection {
  text: string;
  segments: ProjectionSegment[];
  decorations: ProjectionDecoration[];
}

export function normalizeProjection(
  source: string,
  { code, mappings }: PrintResult<CodeInformation>,
  diagnosticSpans: TypingTranspileState["diagnosticSpans"],
): Projection {
  const segments: ProjectionSegment[] = [];
  const decorations: ProjectionDecoration[] = [];
  for (const m of mappings) {
    // Ignore the fallback Program mapping emitted for a file with no
    // source writes. It would cover the synthesized imports as well.
    if (m.data === PROGRAM_MAPPING_DATA) continue;
    const anchor = m.data === COMPLETION_ANCHOR_DATA;
    if (m.generatedEnd === m.generatedStart && !anchor) continue;
    const start = Math.min(m.sourceStart, source.length);
    const end = Math.min(m.sourceEnd, source.length);
    const data = m.data;
    if (data.directActionStub || data.literalFromId || data.gtsAttribute) {
      decorations.push({
        start,
        end,
        kind: data.directActionStub
          ? "directActionStub"
          : data.literalFromId
            ? "literalFromId"
            : "gtsAttribute",
      });
    }
    const text = code.slice(m.generatedStart, m.generatedEnd);
    const exact = text === source.slice(start, end);
    const diagnostic = !data.completion || data.directActionStub;
    let usage: ProjectionSegment["usage"] = "source";
    if (anchor) usage = "completion";
    else if (diagnostic) usage = "diagnostic";
    else if (!exact && text === "(") usage = "signature";
    segments.push({
      virtualStart: m.generatedStart,
      virtualEnd: m.generatedEnd,
      originalStart: start,
      originalEnd: end,
      kind: exact && !diagnostic ? "verbatim" : "atom",
      usage,
    });
  }
  for (const { range, generatedStart, length } of diagnosticSpans) {
    segments.push({
      virtualStart: generatedStart,
      virtualEnd: generatedStart + length,
      originalStart: range[0],
      originalEnd: range[1],
      kind: "atom",
      usage: "diagnostic",
    });
  }
  segments.sort((a, b) => a.virtualStart - b.virtualStart);
  return { text: code, segments, decorations };
}
