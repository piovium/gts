import type { Projection, ProjectionSegment } from "./types.ts";

// TypeScript 7.1 contentmapper.schema.json. This subset needs no SDK at runtime.
export type TypeScriptMapping = [
  virtualStart: number,
  virtualLength: number,
  originalStart: number,
  originalLength: number,
  kind: 0 | 1,
  features: number,
];

// SpanMapFeature. Formatting belongs to the GTS formatter, and diagnostic
// spans must not intercept language service queries.
const features = {
  source: 0xfffff & ~2048,
  signature: 2,
  completion: 4,
  autoImport: 1024, // CodeActions. Keep insertion points out of cursor queries.
  diagnostic: 0,
} satisfies Record<ProjectionSegment["usage"], number>;

function completionPoint(virtual: number, original: number): TypeScriptMapping {
  return [virtual, 0, original, 0, 0, features.completion];
}

/** Expand the compact projection only for consumers of TypeScript's span map. */
export function toTypeScriptMappings({
  text,
  segments,
}: Projection): TypeScriptMapping[] {
  // TS uses the first segment starting at a position. A diagnostic point
  // before a token would hide that token from exact edits and diagnostics.
  const spans = segments.filter(
    (s, i) =>
      s.usage !== "diagnostic" ||
      s.virtualStart !== s.virtualEnd ||
      segments[i + 1]?.virtualStart !== s.virtualStart,
  );
  const mappings: TypeScriptMapping[] = [];
  for (const [i, s] of spans.entries()) {
    const next = spans[i + 1];
    if (s.usage === "completion") {
      const atToken = next?.virtualStart === s.virtualStart;
      if (
        atToken &&
        next.kind === "verbatim" &&
        next.originalStart === s.originalStart &&
        s.originalStart === s.originalEnd
      ) {
        continue;
      }
      // In `f(1, ,)` the second comma carries the missing-argument error.
      // Use the unmapped space after the first comma for the initial cursor
      // so the point doesn't shrink that diagnostic to zero characters.
      const cursor =
        atToken && text.endsWith(", ", s.virtualStart)
          ? s.virtualStart - 1
          : s.virtualStart;
      // TS needs an exact position for each cursor in the whitespace run.
      for (let offset = s.originalStart; offset <= s.originalEnd; offset++) {
        mappings.push(completionPoint(cursor, offset));
      }
      continue;
    }
    mappings.push([
      s.virtualStart,
      s.virtualEnd - s.virtualStart,
      s.originalStart,
      s.originalEnd - s.originalStart,
      s.kind === "verbatim" ? 0 : 1,
      // TS tries the first completion candidate. A replacement must not
      // take precedence over the exact cursor at its boundary.
      s.kind === "atom"
        ? features[s.usage] & ~features.completion
        : features[s.usage],
    ]);
    // Both `health |` and `health MaxHealth|` can end at a generated ')'.
    // Preserve the exact cursor when the next character has no source span.
    if (
      ((s.usage === "source" && s.kind === "verbatim") ||
        s.usage === "signature") &&
      s.virtualEnd > s.virtualStart &&
      next &&
      next.virtualStart > s.virtualEnd
    ) {
      mappings.push(completionPoint(s.virtualEnd, s.originalEnd));
    }
  }
  return mappings;
}
