import type { AST } from "../../types.ts";
import { walk } from "zimmerframe";
import type { SourceInfo } from "../index.ts";
import { print, toVolarMapping } from "espolar";
import {
  initialTranspileState,
  type TranspileOption,
  type TranspileState,
} from "../gts.ts";
import { gtsToTypingsWalker, type TypingTranspileState } from "./walker.ts";
import { normalizeProjection, type Projection } from "./projection.ts";
import type { Program } from "estree";
import {
  VERIFICATION_ONLY_MAPPING_DATA,
  type VolarMappingResult,
} from "./mappings.ts";
import { getPrintOptions } from "./printer.ts";
import { getContentStartOffset } from "./content_start.ts";

export interface VolarTranspileOption extends TranspileOption {
  /** Omit editor-only expressions, retaining all type validation. */
  typeCheckingOnly: boolean;
}

function printProjection(
  ast: Program,
  option: VolarTranspileOption,
  sourceInfo: Required<SourceInfo>,
  target: "volar" | "ts7",
) {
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
    lastImportDeclaration: null,
    diagnosticsOnTopNodes: new WeakSet(),
    diagnosticSpans: [],
    contentStartOffset: getContentStartOffset(sourceInfo.content),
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
  // mark lastArgNodes and lastImportDeclaration
  walk(newAst as AST.Node, state, {
    CallExpression(node, { state }) {
      const lastArg = node.arguments.at(-1);
      if (lastArg) {
        state.lastArgNodes.add(lastArg);
      }
    },
    ImportDeclaration(node, { state }) {
      state.lastImportDeclaration = [node, !state.sourceNodes.has(node)];
    },
  });
  walk(newAst, state, {
    Program(node, { state }) {
      const lastImportDeclarationNode = state.lastImportDeclaration?.[0];
      // break continuous gap between last import declaration and its next node
      if (lastImportDeclarationNode) {
        const index = node.body.indexOf(lastImportDeclarationNode);
        if (index >= 0) {
          node.body.splice(index + 1, 0, { type: "EmptyStatement" });
        }
      }
    },
  });

  const result = print(
    newAst,
    getPrintOptions(sourceInfo.content, state, target === "volar"),
  );
  return { result, diagnosticSpans: state.diagnosticSpans };
}

export function transformForVolar(
  ast: Program,
  option: VolarTranspileOption,
  sourceInfo: Required<SourceInfo>,
): VolarMappingResult {
  const { result, diagnosticSpans } = printProjection(
    ast,
    option,
    sourceInfo,
    "volar",
  );
  const mappings = result.mappings.map(toVolarMapping);
  for (const {
    range,
    generatedStart,
    length,
    receiverLength,
  } of diagnosticSpans) {
    for (const size of receiverLength ? [length, receiverLength] : [length]) {
      mappings.push({
        sourceOffsets: [...range],
        lengths: [0, 0],
        generatedOffsets: [generatedStart, generatedStart + size],
        data: VERIFICATION_ONLY_MAPPING_DATA,
      });
    }
  }
  return { code: result.code, mappings };
}

export function transformProjection(
  ast: Program,
  option: VolarTranspileOption,
  sourceInfo: Required<SourceInfo>,
): Projection {
  const { result, diagnosticSpans } = printProjection(
    ast,
    option,
    sourceInfo,
    "ts7",
  );
  return normalizeProjection(sourceInfo.content, result, diagnosticSpans);
}

export type { VolarMappingResult } from "./mappings.ts";
