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
  /** A verbatim span maps character by character. An atom maps as a unit. */
  kind: "verbatim" | "atom";
  /**
   * - source: ordinary language service queries and edits.
   * - signature: signature help at a generated '(' in an attribute call.
   * - completion: map every cursor in [originalStart, originalEnd] to virtualStart.
   * - autoImport: insertion point for a new import.
   * - diagnostic: map errors back to GTS without intercepting cursor queries.
   */
  usage: "source" | "signature" | "completion" | "autoImport" | "diagnostic";
}

export interface ProjectionDecoration {
  start: number;
  end: number;
  /**
   * - gtsAttribute: highlight the attribute name and trigger signature help on space.
   * - literalFromId: highlight an unquoted identifier as a string.
   * - directActionStub: place the implicit ~action CodeLens on the leading colon.
   */
  kind: "gtsAttribute" | "literalFromId" | "directActionStub";
}

export interface Projection {
  text: string;
  segments: ProjectionSegment[];
  decorations: ProjectionDecoration[];
}
