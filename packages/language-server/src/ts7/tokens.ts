import type {
  SemanticToken,
  SemanticTokens,
  SemanticTokensLegend,
} from "@volar/language-service-v3";
import { legend } from "./plugin.ts";

// Preserve all native indices so TS and JS responses can pass through untouched.
export function extendLegend(
  native?: SemanticTokensLegend,
): SemanticTokensLegend {
  return {
    tokenTypes: [
      ...new Set([...(native?.tokenTypes ?? []), ...legend.tokenTypes]),
    ],
    tokenModifiers: [
      ...new Set([...(native?.tokenModifiers ?? []), ...legend.tokenModifiers]),
    ],
  };
}

function decode(data: number[]): SemanticToken[] {
  const tokens: SemanticToken[] = [];
  let line = 0;
  let column = 0;
  for (let i = 0; i < data.length; i += 5) {
    line += data[i];
    column = (data[i] ? 0 : column) + data[i + 1];
    tokens.push([line, column, data[i + 2], data[i + 3], data[i + 4]]);
  }
  return tokens;
}

// Both streams are sorted and use the same legend. For identical spans keep
// TS's classification and attach the DSL modifier. Prefer TS on partial overlaps.
export function mergeTokens(
  native: SemanticTokens | null,
  gts: SemanticTokens | undefined,
): SemanticTokens {
  if (!gts?.data.length) return native ?? { data: [] };
  const ts = decode(native?.data ?? []);
  const extra = decode(gts.data);
  const data: number[] = [];
  let line = 0;
  let column = 0;
  let end = 0;
  function emit([l, c, length, type, mods]: SemanticToken) {
    if (line === l && c < end) return;
    data.push(l - line, line === l ? c - column : c, length, type, mods);
    line = l;
    column = c;
    end = c + length;
  }
  let i = 0;
  for (const token of extra) {
    const [l, c, length] = token;
    while (
      i < ts.length &&
      (ts[i][0] < l || (ts[i][0] === l && ts[i][1] + ts[i][2] <= c))
    ) {
      emit(ts[i++]);
    }
    const next = ts[i];
    if (next && next[0] === l && next[1] < c + length) {
      if (next[1] === c && next[2] === length) next[4] |= token[4];
    } else {
      emit(token);
    }
  }
  while (i < ts.length) emit(ts[i++]);
  return { data };
}
