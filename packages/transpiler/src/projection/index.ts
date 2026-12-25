import type { AST } from "../types.ts";
import { walk } from "zimmerframe";
import { print, type PrintResult } from "espolar";
import {
  initialTranspileState,
  type TranspileState,
} from "../transform/gts.ts";
import { gtsToTypingsWalker, type TypingTranspileState } from "./walker.ts";
import type { Program } from "estree";
import { getPrintOptions, matchesSource, type MappingData } from "./printer.ts";
import type { SourceInfo } from "../transform/index.ts";
import type {
  Projection,
  ProjectionDecoration,
  ProjectionOptions,
  ProjectionSegment,
} from "./types.ts";

function toProjection(
  source: string,
  { code, mappings }: PrintResult<MappingData>,
): Projection {
  const segments: ProjectionSegment[] = [];
  const decorations: ProjectionDecoration[] = [];
  for (const m of mappings) {
    const kind = m.data.kind;
    const start = m.sourceStart;
    const end = m.sourceEnd;
    if (
      kind === "gtsAttribute" ||
      kind === "literalFromId" ||
      kind === "directActionStub"
    ) {
      decorations.push({ start, end, kind: kind });
    }
    const diagnostic = kind === "diagnostic" || kind === "directActionStub";
    const exact = !diagnostic && matchesSource(source, code, m);
    let usage: ProjectionSegment["usage"] = "source";
    if (kind === "completion" || kind === "autoImport") {
      usage = kind;
    } else if (diagnostic) {
      usage = "diagnostic";
    } else if (!exact && code.slice(m.generatedStart, m.generatedEnd) === "(") {
      usage = "signature";
    }
    segments.push({
      virtualStart: m.generatedStart,
      virtualEnd: m.generatedEnd,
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
  return toProjection(sourceInfo.content, result);
}
