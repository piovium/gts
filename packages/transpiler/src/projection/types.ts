import type { TranspileOption } from "../transform/gts.ts";

export interface ProjectionOptions extends TranspileOption {
  /** Omit editor-only expressions, retaining all type validation. */
  typeCheckingOnly: boolean;
}

export interface ProjectionSegment {
  virtualStart: number;
  virtualEnd: number;
  originalStart: number;
  originalEnd: number;
  kind: "verbatim" | "atom";
  usage: "source" | "signature" | "completion" | "autoImport" | "diagnostic";
}

export interface ProjectionDecoration {
  start: number;
  end: number;
  kind: "gtsAttribute" | "literalFromId" | "directActionStub";
}

export type MappingKind =
  | "program"
  | "source"
  | "completion"
  | "autoImport"
  | "diagnostic"
  | ProjectionDecoration["kind"];

export interface Projection {
  text: string;
  segments: ProjectionSegment[];
  decorations: ProjectionDecoration[];
}
