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
import type {
  MappingKind,
  Projection,
  ProjectionDecoration,
  ProjectionOptions,
  ProjectionSegment,
} from "./types.ts";

function normalizeProjection(
  source: string,
  { code, mappings }: PrintResult<MappingKind>,
): Projection {
  const segments: ProjectionSegment[] = [];
  const decorations: ProjectionDecoration[] = [];
  // espolar appends extra mappings after regular writes. A stable sort
  // gives the actual token priority over a next-character fallback.
  mappings.sort((a, b) => a.generatedStart - b.generatedStart);
  for (const m of mappings) {
    const data = m.data;
    if (data === "unmapped") continue;
    const previous = segments.at(-1);
    if (previous && m.generatedStart < previous.virtualEnd) continue;
    const start = Math.min(m.sourceStart, source.length);
    const end = Math.min(m.sourceEnd, source.length);
    if (
      data === "gtsAttribute" ||
      data === "literalFromId" ||
      data === "directActionStub"
    ) {
      decorations.push({ start, end, kind: data });
    }
    const diagnostic = data === "diagnostic" || data === "directActionStub";
    const virtualEnd = Math.min(m.generatedEnd, code.length);
    const text = code.slice(m.generatedStart, virtualEnd);
    const exact = !diagnostic && text === source.slice(start, end);
    // Merge contiguous copies only after checking their text. This also
    // absorbs zero-width gaps between adjacent statements without losing
    // the empty source range of a standalone attribute hint.
    if (
      data === "source" &&
      exact &&
      previous?.kind === "verbatim" &&
      previous.usage === "source" &&
      previous.virtualEnd === m.generatedStart &&
      previous.originalEnd === start
    ) {
      previous.virtualEnd = virtualEnd;
      previous.originalEnd = end;
      continue;
    }
    let usage: ProjectionSegment["usage"] = "source";
    if (data === "completion" || data === "autoImport") usage = data;
    else if (diagnostic) usage = "diagnostic";
    else if (!exact && text === "(") usage = "signature";
    segments.push({
      virtualStart: m.generatedStart,
      virtualEnd,
      originalStart: start,
      originalEnd: end,
      kind: exact ? "verbatim" : "atom",
      usage,
    });
  }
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
  return normalizeProjection(sourceInfo.content, result);
}
