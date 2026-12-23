import type { AST } from "../../types.ts";
import { walk } from "zimmerframe";
import type { SourceInfo } from "../index.ts";
import { print } from "espolar";
import {
  initialTranspileState,
  type TranspileOption,
  type TranspileState,
} from "../gts.ts";
import { gtsToTypingsWalker, type TypingTranspileState } from "./walker.ts";
import { normalizeProjection, type Projection } from "./projection.ts";
import type { Program } from "estree";
import { getPrintOptions } from "./printer.ts";
export interface ProjectionOptions extends TranspileOption {
  /** Omit editor-only expressions, retaining all type validation. */
  typeCheckingOnly: boolean;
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
    lastImportDeclaration: null,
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
  // mark lastArgNodes and lastImportDeclaration
  walk(newAst as AST.Node, state, {
    CallExpression(node, { state }) {
      const lastArg = node.arguments.at(-1);
      if (lastArg) {
        state.lastArgNodes.add(lastArg);
      }
    },
    ImportDeclaration(node, { state }) {
      state.lastImportDeclaration = node;
    },
  });
  walk(newAst, state, {
    Program(node, { state }) {
      const lastImportDeclarationNode = state.lastImportDeclaration;
      // break continuous gap between last import declaration and its next node
      if (lastImportDeclarationNode) {
        const index = node.body.indexOf(lastImportDeclarationNode);
        if (index >= 0) {
          node.body.splice(index + 1, 0, { type: "EmptyStatement" });
        }
      }
    },
  });

  const result = print(newAst, getPrintOptions(sourceInfo.content, state));
  return normalizeProjection(sourceInfo.content, result, state.diagnosticSpans);
}
