import type { Comment as AcornComment } from "acorn";
import type {
  Identifier,
  Literal,
  NewExpression,
  Node,
  Program,
  SimpleCallExpression,
} from "estree";
import {
  type PrintOptions,
  type AST as EspolarAST,
  defaultPrinters,
  DO_NOT_COMBINE,
  type SourceRange,
  type PrinterContext,
} from "espolar";
import type { MappingKind } from "./projection.ts";
import type {
  TypingTranspileState,
  GTSAttributeNameHintStatement,
} from "./walker.ts";

function nextLine(source: string, offset: number): number | undefined {
  const lineBreak = /^[ \t]*(?:\r\n?|[\n\u2028\u2029])/.exec(
    source.slice(offset),
  );
  return lineBreak ? offset + lineBreak[0].length : undefined;
}

// Leave the hashbang and detached file header above new imports, and keep
// comments attached to the first declaration (in particular JSDoc) below.
function importStart(source: string, program: Program): number {
  const first = program.body[0];
  const comments = (first?.leadingComments ?? []) as AcornComment[];
  let start = source.startsWith("\uFEFF") ? 1 : 0;
  for (const comment of comments) {
    const after = nextLine(source, comment.end);
    if (after === undefined) continue;
    if (nextLine(source, after) !== undefined) return after;
    if (
      source.startsWith("#!", comment.start) ||
      source.startsWith("///", comment.start) ||
      source.startsWith("/*!", comment.start)
    ) {
      start = after;
    }
  }
  return start;
}

function afterImport(source: string, range: SourceRange, node: Node): number {
  let offset = range.end;
  for (const comment of (node.trailingComments ?? []) as AcornComment[]) {
    const after = nextLine(source, offset);
    if (after !== undefined) return after;
    offset = comment.end;
  }
  // With more code on the same line, insert before the import instead.
  return nextLine(source, offset) ?? range.start;
}

export function getPrintOptions(
  source: string,
  state: TypingTranspileState,
  program: Program,
): PrintOptions<MappingKind> {
  const start = importStart(source, program);
  return {
    source,
    // TS 7 distinguishes exact copies from equal-length replacements.
    combineMappingData: () => DO_NOT_COMBINE,
    isUntouched: (node) => {
      if (node.type === "Identifier" && (node as Identifier).isDummy) {
        return false;
      }
      if ((node.type as string) === "ErrorStatement") {
        return false;
      }
      if (state.attributeNameNodes.has(node as Identifier | Literal)) {
        return false;
      }
      return state.sourceNodes.has(node as Node);
    },

    printCommentsOnUntouchedNodes: true,
    getLeadingComments: (node) => (node as Node).leadingComments,
    getTrailingComments: (node) => (node as Node).trailingComments,
    getMappingData: (node) => (node?.type === "Program" ? "program" : "source"),
    beforeWriteNode: ({ node, context }) => {
      // Sorted imports may put a new module before the first synthetic import.
      if (node.type === "ImportDeclaration" && context.generatedOffset === 0) {
        context.writeMapped("", start, start, "autoImport");
      }
      const fragment = state.fragments.get(node as Node);
      if (fragment) {
        const { diagnostic } = fragment;
        if (diagnostic) {
          state.diagnosticSpans.push({
            range: diagnostic.range,
            generatedStart: context.generatedOffset + diagnostic.offset,
            length: diagnostic.length,
          });
        }
        context.write(fragment.text);
        return false;
      }
    },
    afterWriteNode: ({ node, context, range }) => {
      if (node.type !== "ImportDeclaration") return;
      // TS inserts after the first line break following the preceding import.
      // Isolate this exact edit position from adjacent source mappings.
      const offset = range ? afterImport(source, range, node as Node) : start;
      context.write("\n");
      context.writeMapped("", offset, offset, "autoImport");
      if (range) context.write("\n");
    },
    printers: {
      // 1) Make the print of dummy identifier print nothing.
      //    Exception: if GTS attribute list's last argument is dummy, e.g.
      //        foo bar, ;
      //                ^~ here
      //    Then the printed JS will be `foo(bar, )` which WILL NOT be syntax error in ES6.
      //    So we mark the lastArg manually and print an additional comma
      //    for this dummy identifier, i.e. `foo(bar,,)` and TypeScript will recognize the error.
      // 2) Add mapping data "gtsAttribute" to GTS attribute name identifiers and literals.
      //    This will be recognized as "*.gtsAttribute" semantic token in language service plugin
      //    and remapped to "emphasis" in the language client that rendered as italic.
      Identifier(node, context) {
        const identifier = node as Identifier;
        const receiver = state.receivers.get(identifier);
        if (receiver) {
          state.diagnosticSpans.push({
            ...receiver,
            generatedStart: context.generatedOffset,
          });
        }
        if (identifier.range && state.bindingNames.has(identifier)) {
          context.writeMapped(identifier.name, ...identifier.range);
          context.writeNode(node.typeAnnotation);
        } else if (identifier.isDummy && identifier.range) {
          const text = state.lastArgNodes.has(identifier) ? "," : "";
          // Keep the cursor immediately after the generated member dot for ":".
          const [start, end] = identifier.range;
          const shortcut = !text && source[start - 1] === ":";
          context.writeMapped(
            text,
            start,
            end,
            shortcut ? "completion" : undefined,
          );
        } else if (
          identifier.range &&
          state.attributeNameNodes.has(identifier)
        ) {
          context.writeMapped(
            identifier.name,
            identifier.range[0],
            identifier.range[1],
            "gtsAttribute",
          );
        } else {
          defaultPrinters.Identifier(node, context);
        }
      },
      Literal(node, context) {
        const generatedStart = context.generatedOffset;
        let directActionStubRange: SourceRange | undefined;
        if (state.literalFromIdentifier.has(node) && node.range) {
          // For string literals generated from identifiers, add mappings from only the content of literal
          // to the identifier, so the highlight, auto-complete, etc. will work correctly.
          const text = JSON.stringify(node.value);
          context.write('"');
          context.writeMapped(
            text.slice(1, -1),
            node.range[0],
            node.range[1],
            "literalFromId",
          );
          context.write('"');
        } else if (state.attributeNameNodes.has(node) && node.range) {
          context.writeMapped(
            node.raw ?? JSON.stringify((node as EspolarAST.Literal).value),
            node.range[0],
            node.range[1],
            "gtsAttribute",
          );
        } else if (
          (directActionStubRange = state.directActionStubRange.get(node))
        ) {
          // For direct action stubs, add mappings from this expression statement line to the
          // start of original direct action start position. Add `directActionStub` data
          // for recognizing them in language service plugin.
          context.writeMapped(
            node.raw ?? JSON.stringify((node as EspolarAST.Literal).value),
            directActionStubRange.start,
            directActionStubRange.start + 1,
            "directActionStub",
          );
        } else {
          defaultPrinters.Literal(node, context);
        }
        // For generated `import xxx from "yyy"`, add mappings from xxx and yyy
        // to the top-of-file for diagnostics around missing / wrong imports. [[1]]
        if (state.diagnosticsOnTopNodes.has(node)) {
          const generatedEnd = context.generatedOffset;
          context.createExtraMapping(
            { start: 0, end: 1 },
            generatedStart,
            generatedEnd,
            "diagnostic",
          );
        }
      },
      // Same as [[1]]
      ImportDefaultSpecifier(node, context) {
        const generatedStart = context.generatedOffset;
        defaultPrinters.ImportDefaultSpecifier(node, context);
        if (state.diagnosticsOnTopNodes.has(node)) {
          const generatedEnd = context.generatedOffset;
          context.createExtraMapping(
            { start: 0, end: 1 },
            generatedStart,
            generatedEnd,
            "diagnostic",
          );
        }
      },
      // Same as [[1]]
      ImportSpecifier(node, context) {
        const generatedStart = context.generatedOffset;
        defaultPrinters.ImportSpecifier(node, context);
        if (state.diagnosticsOnTopNodes.has(node)) {
          const generatedEnd = context.generatedOffset;
          context.createExtraMapping(
            { start: 0, end: 1 },
            generatedStart,
            generatedEnd,
            "diagnostic",
          );
        }
      },
      // @ts-expect-error This is a custom node type that don't have typing.
      // @see `GTSAttributeNameHintStatement`
      GTSAttributeNameHintStatement(
        node: GTSAttributeNameHintStatement,
        context: PrinterContext<MappingKind>,
      ) {
        context.writeNode(node.object as EspolarAST.Node);
        context.write(".");
        context.writeSource(node.whiteSpaceStart, node.whiteSpaceEnd);
        context.write("// @ts-ignore\nωAttrNameHint;");
      },
      ErrorStatement(node: any, context: PrinterContext<MappingKind>) {
        if (node.range) {
          context.writePreservedNode(node);
        } else {
          // Emit a TS error indicate the error. This should not happen.
          context.write(
            `((_: never) => 0)(${JSON.stringify(node.error ?? "Unknown error")});`,
          );
        }
      },
    },
    // Enable triggering signature completion
    experimentalGetLeftParenSourceRange: (node) => {
      const callLike = node as SimpleCallExpression | NewExpression;
      if (callLike.lParenRange) {
        return {
          start: callLike.lParenRange[0],
          end: callLike.lParenRange[1],
        };
      }
      return state.namedAttributeCalleeLParenRange.get(callLike.callee);
    },
  };
}
