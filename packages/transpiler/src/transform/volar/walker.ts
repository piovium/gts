import type { Visitors } from "zimmerframe";
import type {
  ArrowFunctionExpression,
  Comment,
  EmptyStatement,
  ExportNamedDeclaration,
  Expression,
  ExpressionStatement,
  GTSDefineStatement,
  Identifier,
  ImportDeclaration,
  Literal,
  MemberExpression,
  Node,
  Program,
  SimpleLiteral,
  Statement,
  VariableDeclaration,
  VariableDeclarator,
} from "estree";
import {
  commonGtsVisitor,
  type ExternalizedBinding,
  type TranspileState,
} from "../gts.ts";
import { createReplacementHolder } from "./replacements.ts";
import type { SourceRange } from "espolar";

interface ExternalizedTypedBinding extends ExternalizedBinding {
  typingId: Identifier;
  leadingComments?: Comment[];
}

export interface TypingTranspileState extends TranspileState {
  typeCheckingOnly: boolean;
  externalizedBindings: ExternalizedTypedBinding[];
  idCounter: number;
  rootVmId: Identifier;
  utilNsId: Identifier;
  MetaLit: Literal;
  NamedDefinitionLit: Literal;
  defineLeadingComments: Comment[] | undefined;
  // type of current VM's definition
  vmDefTypeIdStack: Identifier[];
  // current collected Attribute names
  attrsOfCurrentVm: string[][];
  // type of current Meta
  metaTypeIdStack: Identifier[];
  // type of final Meta
  finalMetaTypeIdStack: Identifier[];
  // `obj` of `obj.attr(...)`
  // attrLhsIdStack: Identifier[];
  /** Pending statements to be inserted to the top-level */
  typingPendingStatements: Statement[];
  replacementTag: Identifier;
  /** untouched source nodes */
  sourceNodes: WeakSet<Node>;
  /** GTS' attribute name nodes */
  attributeNameNodes: WeakSet<Identifier | Literal>;
  /**
   * For each callee of typing source of GTS' attribute names, map the character
   * after the name (typically whitespace) as the lParen of CallExpression
   */
  namedAttributeCalleeLParenRange: WeakMap<Node, SourceRange>;
  /**
   * For each GTSDirectFunction, map a generated stub statement to the range of
   * GTSDirectFunction itself. This extra mapping is used to insert CodeLens that
   * mark the start position of direct action body.
   */
  directActionStubRange: WeakMap<Node, SourceRange>;
  /**
   * String literal nodes that are derived from identifiers.
   * - sourceStart += 1
   * - sourceLength -= 2
   */
  literalFromIdentifier: WeakSet<Literal>;
  /** Nodes that are last arguments of a CallExpression */
  lastArgNodes: WeakSet<Node>;
  /**
   * The last import declaration and whether it is a generated one.
   * This declaration marks the TS auto-import insertion point if it's generated.
   */
  lastImportDeclaration: [node: ImportDeclaration, generated: boolean] | null;
  /** Nodes that have a diagnostic mappings to the top of the file */
  diagnosticsOnTopNodes: WeakSet<Node>;
  /** Extra mappings, the generated range will be found by the needle after replacement */
  extraMappings: {
    sourceOffset: number;
    sourceLength: number;
    lengths: number[];
    generatedNeedle: string;
  }[];
  /** Character offset after hashbang and file-scope leading comments */
  contentStartOffset: number;
}

/**
 * Map whitespaces inside named attribute blocks to include a "NameHintStatement", which printed
 * as following:
 * ```ts
 * __gts_attr_obj.      ;
 * //             ^~~~~~ these whitespaces are mapped from source
 * ```
 * so that when user press Ctrl+Space inside whitespace characters, they can get hint of available
 * attribute names inside this block.
 */
export interface GTSAttributeNameHintStatement {
  type: "GTSAttributeNameHintStatement";
  object: Identifier;
  whiteSpaceStart: number;
  whiteSpaceEnd: number;
}

const EMPTY: EmptyStatement = { type: "EmptyStatement" };
const ATTR_HINT_ATTR_NAME = JSON.stringify("~attrNameHint");

const enterVMFromRoot = (state: TypingTranspileState) => {
  let defTypeId: Identifier = {
    type: "Identifier",
    name: `__gts_rootVmDefType_${state.idCounter++}`,
  };
  let metaTypeId: Identifier = {
    type: "Identifier",
    name: `__gts_rootVmInitMetaType_${state.idCounter++}`,
  };
  let finalMetaTypeId: Identifier = {
    type: "Identifier",
    name: `__gts_rootVmFinalMetaType_${state.idCounter++}`,
  };
  state.typingPendingStatements.push(
    createReplacementHolder(state, {
      type: "enterVMFromRoot",
      vm: state.rootVmId.name,
      defType: defTypeId.name,
      metaType: metaTypeId.name,
    }),
  );
  state.vmDefTypeIdStack.push(defTypeId);
  state.metaTypeIdStack.push(metaTypeId);
  state.finalMetaTypeIdStack.push(finalMetaTypeId);
  state.attrsOfCurrentVm.push([]);
};
const enterVMFromAttr = (
  state: TypingTranspileState,
  returningId: Identifier,
) => {
  const defTypeId: Identifier = {
    type: "Identifier",
    name: `__gts_nestedVm_${state.idCounter++}`,
  };
  const metaTypeId: Identifier = {
    type: "Identifier",
    name: `__gts_nestedVmInitMetaType_${state.idCounter++}`,
  };
  const finalMetaTypeId: Identifier = {
    type: "Identifier",
    name: `__gts_nestedVmFinalMetaType_${state.idCounter++}`,
  };
  state.typingPendingStatements.push(
    createReplacementHolder(state, {
      type: "enterVMFromAttr",
      returnType: returningId.name,
      defType: defTypeId.name,
      metaType: metaTypeId.name,
    }),
  );
  state.vmDefTypeIdStack.push(defTypeId);
  state.metaTypeIdStack.push(metaTypeId);
  state.finalMetaTypeIdStack.push(finalMetaTypeId);
  state.attrsOfCurrentVm.push([]);
};

interface ExitVMResult {
  finalMetaId: Identifier;
}

const exitVM = (
  state: TypingTranspileState,
  errorRange?: [number, number],
): ExitVMResult => {
  const currentDefTypeId = state.vmDefTypeIdStack.pop()!;
  const currentMetaId = state.metaTypeIdStack.pop()!;
  const finalMetaId = state.finalMetaTypeIdStack.pop()!;
  const collectedAttrNames = state.attrsOfCurrentVm.pop()!;
  state.typingPendingStatements.push(
    createReplacementHolder(state, {
      type: "exitVM",
      metaType: currentMetaId.name,
      defType: currentDefTypeId.name,
      finalMetaType: finalMetaId.name,
      collectedAttrs: collectedAttrNames,
      errorRange,
    }),
  );
  return { finalMetaId };
};

interface EnterAttrResult {
  lhsId: Identifier;
}

const enterAttr = (
  state: TypingTranspileState,
  attrName: string,
): EnterAttrResult => {
  const defTypeId = state.vmDefTypeIdStack.at(-1);
  const metaTypeId = state.metaTypeIdStack.at(-1);
  if (!defTypeId || !metaTypeId) {
    // FIXME error handling?
    return {
      lhsId: { type: "Identifier", name: "__gts_invalid_attr_obj" },
    };
  }
  state.attrsOfCurrentVm.at(-1)!.push(attrName);
  const lhsId: Identifier = {
    type: "Identifier",
    name: `__gts_attr_obj_${state.idCounter++}`,
  };
  state.typingPendingStatements.push(
    createReplacementHolder(state, {
      type: "enterAttr",
      defType: defTypeId.name,
      metaType: metaTypeId.name,
      lhs: lhsId.name,
      attrName,
      hintOnly: attrName === ATTR_HINT_ATTR_NAME,
    }),
  );
  return { lhsId };
};

const genBindingTyping = (
  state: TypingTranspileState,
  info: {
    attrName: string;
    typingId: Identifier;
  },
) => {
  const finalMetaId = state.finalMetaTypeIdStack.at(-1);
  const defTypeId = state.vmDefTypeIdStack.at(-1);
  if (!finalMetaId || !defTypeId) {
    return;
  }
  state.typingPendingStatements.push(
    createReplacementHolder(state, {
      type: "createBindingTyping",
      finalMetaType: finalMetaId.name,
      defType: defTypeId.name,
      attrName: info.attrName,
      typingId: info.typingId.name,
    }),
  );
};

const exitAttr = (
  state: TypingTranspileState,
  attrName: string,
  innerVMFinalMetaId: Identifier,
  returningId: Identifier,
) => {
  const currentDefId = state.vmDefTypeIdStack.at(-1);
  if (!currentDefId) {
    return;
  }
  const newMetaTypeId: Identifier = {
    type: "Identifier",
    name: `__gts_newMeta__${state.idCounter++}`,
  };
  const [oldMetaTypeId] = state.metaTypeIdStack.splice(-1, 1, newMetaTypeId);
  state.typingPendingStatements.push(
    createReplacementHolder(state, {
      type: "exitAttr",
      defType: currentDefId.name,
      attrName,
      innerMetaType: innerVMFinalMetaId.name,
      oldMetaType: oldMetaTypeId.name,
      newMetaType: newMetaTypeId.name,
      returnType: returningId.name,
    }),
  );
};

const insertHintStatement = (
  state: TypingTranspileState,
  whiteSpaceStart: number,
  whiteSpaceEnd: number,
) => {
  if (state.typeCheckingOnly) {
    // type-checking do not need insert hint statement
    return;
  }
  const { lhsId } = enterAttr(state, ATTR_HINT_ATTR_NAME);
  state.typingPendingStatements.push({
    type: "GTSAttributeNameHintStatement",
    object: lhsId,
    whiteSpaceStart,
    whiteSpaceEnd,
  } satisfies GTSAttributeNameHintStatement as any);
  // do NOT exitAttr (rewrite meta) since hint is a incomplete structure
};

export const gtsToTypingsWalker: Visitors<Node, TypingTranspileState> = {
  Program(node, { state, visit }) {
    const body: Program["body"] = [];
    for (const stmt of node.body) {
      if (
        (stmt as Statement | GTSDefineStatement).type === "GTSDefineStatement"
      ) {
        state.defineLeadingComments = stmt.leadingComments;
        visit(stmt);
        body.push(...state.typingPendingStatements);
        state.typingPendingStatements = [];
      } else {
        body.push(visit(stmt) as Statement);
      }
    }
    for (const extBinding of state.externalizedBindings) {
      const varDecl: VariableDeclaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [
          {
            type: "VariableDeclarator",
            id: extBinding.bindingName,
            // @ts-expect-error TS property not provided in ESTree
            typeAnnotation: {
              type: "TSTypeAnnotation",
              typeAnnotation: {
                type: "TSTypeReference",
                typeName: extBinding.typingId,
              },
            },
            init: {
              type: "TSNonNullExpression",
              expression: {
                type: "Literal",
                value: null,
              } satisfies Expression,
            } as any,
          },
        ],
      };
      if (extBinding.export) {
        body.unshift({
          type: "ExportNamedDeclaration",
          declaration: varDecl,
          specifiers: [],
          source: null,
          attributes: [],
          leadingComments: extBinding.leadingComments,
        } as ExportNamedDeclaration);
      } else {
        varDecl.leadingComments = extBinding.leadingComments;
        body.unshift(varDecl);
      }
    }
    const importDecls: ImportDeclaration[] = [];
    importDecls.push(
      {
        type: "ImportDeclaration",
        specifiers: [
          {
            type: "ImportDefaultSpecifier",
            local: state.rootVmId,
          },
        ],
        source: {
          type: "Literal",
          value: `${state.providerImportSource}/vm`,
        },
        attributes: [],
      },
      {
        type: "ImportDeclaration",
        specifiers: [
          {
            type: "ImportSpecifier",
            imported: { type: "Identifier", name: "createDefine" },
            local: state.createDefineFnId,
          },
          {
            type: "ImportSpecifier",
            imported: { type: "Identifier", name: "createBinding" },
            local: state.createBindingFnId,
          },
          {
            type: "ImportSpecifier",
            imported: { type: "Identifier", name: "TypingUtils" },
            local: state.utilNsId,
          },
        ],
        source: { type: "Literal", value: state.runtimeImportSource },
        attributes: [],
      },
    );
    for (const importDecl of importDecls) {
      state.diagnosticsOnTopNodes.add(importDecl.source);
      for (const specifier of importDecl.specifiers) {
        state.diagnosticsOnTopNodes.add(specifier);
      }
    }
    const lastImportDecl =
      importDecls.pop() ??
      ({
        type: "ImportDeclaration",
        specifiers: [],
        source: { type: "Literal", value: "" },
        attributes: [],
      } satisfies ImportDeclaration);
    body.unshift(
      ...importDecls,
      // Add an unrelated statement between system generated imports to make them unsorted,
      // so that TSServer will always insert auto-imports after the last ImportDeclaration.
      // `lastImportDecl` will be marked as insertion point in printer if no user's
      // ImportDeclaration is provided
      {
        type: "ExpressionStatement",
        expression: {
          type: "Literal",
          value: 0,
        },
      },
      lastImportDecl,
    );
    return {
      ...node,
      body,
    };
  },
  GTSDefineStatement(node, { state, visit }) {
    enterVMFromRoot(state);
    visit(node.body) as ExpressionStatement;
    exitVM(state);
    return EMPTY;
  },
  GTSNamedAttributeDefinition(node, { visit, state }) {
    const { name, body, bindingName } = node;
    state.attributeNameNodes.add(name);
    const attrName = JSON.stringify(
      name.type === "Literal" ? String(name.value) : name.name,
    );
    const { lhsId } = enterAttr(state, attrName);
    const positionals = body.positionalAttributes.attributes.map(
      (attr): Expression => {
        if (attr.type === "Identifier" && /^[a-z_]/.test(attr.name)) {
          const lit: SimpleLiteral = {
            type: "Literal",
            value: attr.name,
            loc: attr.loc,
            range: attr.range,
          };
          state.literalFromIdentifier.add(lit);
          return lit;
        } else {
          return visit(attr) as Expression;
        }
      },
    );
    const returnValue: Identifier = {
      type: "Identifier",
      name: `__gts_attrRet_${state.idCounter++}`,
    };
    const callee: MemberExpression = {
      type: "MemberExpression",
      object: lhsId,
      property: name,
      computed: name.type === "Literal",
      optional: false,
    };
    if (name.range) {
      // If the `obj.name` is not callable, the error squiggle begins from `obj` not `name`
      // Add a diagnostic-only mapping from the `name` to a call starting from `obj.`
      // This should be unique since each attribute decl generates a new obj name
      // If the `obj.name` is callable but incompatible `this`, the error squiggle
      // only covers `obj`. Add an extra generated length for that.
      const sourceLength = name.range[1] - name.range[0];
      const generatedNeedle = `${lhsId.name}${name.type === "Literal" ? `[` : `.`}`;
      state.extraMappings.push({
        sourceOffset: name.range[0],
        sourceLength,
        lengths: [generatedNeedle.length, lhsId.name.length],
        generatedNeedle,
      });
      state.namedAttributeCalleeLParenRange.set(callee, {
        start: name.range[1],
        end: name.range[1] + 1,
      });
    }
    state.typingPendingStatements.push({
      type: "VariableDeclaration",
      kind: "const",
      declarations: [
        {
          type: "VariableDeclarator",
          id: returnValue,
          init: {
            type: "CallExpression",
            optional: false,
            callee,
            arguments: positionals,
          },
        },
      ],
    });
    enterVMFromAttr(state, returnValue);
    let exitVMResult: ExitVMResult;
    if (body.namedAttributes) {
      visit(body.namedAttributes);
      exitVMResult = exitVM(state, body.namedAttributes.range);
    } else {
      exitVMResult = exitVM(state, name.range);
    }
    if (bindingName) {
      const export_ = node.bindingAccessModifier !== "private";
      const typingId: Identifier = {
        type: "Identifier",
        name: `__gts_binding_type_${state.externalizedBindings.length}`,
      };
      genBindingTyping(state, {
        attrName,
        typingId,
      });
      state.externalizedBindings.push({
        bindingName: {
          ...bindingName,
          typeAnnotation: {
            type: "TSTypeAnnotation",
            typeAnnotation: {
              type: "TSTypeReference",
              typeName: typingId,
            },
          },
        } as Identifier,
        export: export_,
        typingId,
        leadingComments: state.defineLeadingComments,
      });
    }
    exitAttr(state, attrName, exitVMResult.finalMetaId, returnValue);
    return EMPTY;
  },
  GTSNamedAttributeBlock(node, { state, visit }) {
    // Insert hint statement around each attribute name:
    // ```
    // define foo {
    //   // (1) hidden hint
    //   bar 1; // (2a) hidden hint
    //   baz 2; // (2b) hidden hint
    // }
    // ```
    const attributeListEnd =
      node.directAction?.range?.[0] ?? node.range?.[1] ?? -1;
    const attributeListStart =
      node.attributes[0]?.range?.[0] ?? attributeListEnd;
    // (1)
    if (node.range && attributeListStart > node.range[0] + 1) {
      insertHintStatement(state, node.range[0] + 1, attributeListStart - 1);
    }
    for (let i = 0; i < node.attributes.length; i++) {
      const attribute = node.attributes[i];
      visit(attribute);
      let nextTokenStart: number;
      if (i < node.attributes.length - 1) {
        nextTokenStart = node.attributes[i + 1].range?.[0] ?? -1;
      } else {
        nextTokenStart = attributeListEnd;
      }
      // (2)
      if (attribute.range && nextTokenStart > attribute.range[1]) {
        insertHintStatement(state, attribute.range[1], nextTokenStart - 1);
      }
    }
    if (node.directAction) {
      const stubStatement: ExpressionStatement = {
        type: "ExpressionStatement",
        expression: { type: "Literal", value: 0 },
      };
      state.typingPendingStatements.push(stubStatement);
      const attrName = JSON.stringify(state.ActionLit.value);
      const { lhsId } = enterAttr(state, attrName);
      const actionNotExistsReplacementStr = `${lhsId.name}[${attrName}]`;
      if (node.directAction.range) {
        const sourceLength =
          node.directAction.range[1] - node.directAction.range[0];
        state.extraMappings.push({
          sourceOffset: node.directAction.range[0],
          sourceLength,
          lengths: [actionNotExistsReplacementStr.length, lhsId.name.length],
          generatedNeedle: actionNotExistsReplacementStr,
        });
        state.directActionStubRange.set(stubStatement.expression, {
          start: node.directAction.range[0],
          end: node.directAction.range[1],
        });
      }
      const fn: ArrowFunctionExpression = {
        type: "ArrowFunctionExpression",
        params: [state.fnArgId],
        body: {
          type: "BlockStatement",
          body: node.directAction.body.map((stmt) => visit(stmt) as Statement),
        },
        expression: false,
      };
      const returnValue: Identifier = {
        type: "Identifier",
        name: `__gts_attrRet_${state.idCounter++}`,
      };
      state.typingPendingStatements.push({
        type: "VariableDeclaration",
        kind: "const",
        declarations: [
          {
            type: "VariableDeclarator",
            id: returnValue,
            init: {
              type: "CallExpression",
              optional: false,
              callee: {
                type: "MemberExpression",
                object: lhsId,
                property: state.ActionLit,
                computed: true,
                optional: false,
              },
              arguments: [fn],
            },
          },
        ],
      });
      // rewriting meta is unnecessary since direct action must be the last attribute
      // exitAttr(state, returnValue);
    }
    return EMPTY;
  },
  ...(commonGtsVisitor as Visitors<Node, TypingTranspileState>),
};
