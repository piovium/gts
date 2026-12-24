import type { AST } from "../types.ts";
import { walk } from "zimmerframe";
import { print } from "espolar";
import {
  initialTranspileState,
  type TranspileState,
} from "../transform/gts.ts";
import { gtsToTypingsWalker, type TypingTranspileState } from "./walker.ts";
import type { Program } from "estree";
import { getPrintOptions } from "./printer.ts";
import type { PrintResult } from "espolar";
import type { SourceInfo } from "../transform/index.ts";
import type { MappingKind, Projection, ProjectionDecoration, ProjectionOptions, ProjectionSegment } from "./types.ts";

function normalizeProjection(
  source: string,
  { code, mappings }: PrintResult<MappingKind>,
  diagnosticSpans: TypingTranspileState["diagnosticSpans"],
): Projection {
  const segments: ProjectionSegment[] = [];
  const decorations: ProjectionDecoration[] = [];
  for (const m of mappings) {
    // Ignore the fallback Program mapping emitted for a file with no
    // source writes. It would cover the synthesized imports as well.
    const data = m.data;
    if (data === "program") continue;
    const anchor = data === "completion" || data === "autoImport";
    if (m.generatedEnd === m.generatedStart && !anchor) continue;
    const start = Math.min(m.sourceStart, source.length);
    const end = Math.min(m.sourceEnd, source.length);
    if (
      data === "gtsAttribute" ||
      data === "literalFromId" ||
      data === "directActionStub"
    ) {
      decorations.push({ start, end, kind: data });
    }
    const text = code.slice(m.generatedStart, m.generatedEnd);
    const exact = text === source.slice(start, end);
    const diagnostic = data === "diagnostic" || data === "directActionStub";
    let usage: ProjectionSegment["usage"] = "source";
    if (anchor) usage = data;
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

export function transformProjection(
  ast: Program,
  option: ProjectionOptions,
  sourceInfo: Required<SourceInfo>,
): Projection {
  const state: TypingTranspileState = {
    ...(initialTranspileState(option) as Pick<
      TypingTranspileState,
      keyof TranspileState
    >),
    idCounter: 0,
    typingPendingStatements: [],
    rootVmId: { type: "Identifier", name: "__gts_root_vm" },
    utilNsId: { type: "Identifier", name: "__gts_util" },
    fragments: new WeakMap(),
    receivers: new WeakMap(),
    bindingNames: new WeakSet(),
    MetaLit: { type: "Literal", value: "~meta" },
    NamedDefinitionLit: { type: "Literal", value: "~namedDefinition" },
    defineLeadingComments: [],
    vmDefTypeIdStack: [],
    metaTypeIdStack: [],
    finalMetaTypeIdStack: [],
    attrsOfCurrentVm: [],
    typeCheckingOnly: option.typeCheckingOnly,

    sourceNodes: new WeakSet(),
    attributeNameNodes: new WeakSet(),
    namedAttributeCalleeLParenRange: new WeakMap(),
    directActionStubRange: new WeakMap(),
    literalFromIdentifier: new WeakSet(),
    lastArgNodes: new WeakSet(),
    diagnosticsOnTopNodes: new WeakSet(),
    diagnosticSpans: [],
  };
  // mark sourceNodes before the transformation
  walk(ast as AST.Node, state, {
    _(node, { state, next }) {
      if (node.range) {
        state.sourceNodes.add(node);
      }
      next();
    },
  });
  const newAst = walk(ast as AST.Node, state, gtsToTypingsWalker);
  // mark lastArgNodes
  walk(newAst as AST.Node, state, {
    CallExpression(node, { state }) {
      const lastArg = node.arguments.at(-1);
      if (lastArg) {
        state.lastArgNodes.add(lastArg);
      }
    },
  });

  const result = print(newAst, getPrintOptions(sourceInfo.content, state, ast));
  return normalizeProjection(sourceInfo.content, result, state.diagnosticSpans);
}
