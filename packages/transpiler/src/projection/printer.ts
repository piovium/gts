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
  type Mapping,
  type SourceRange,
  type PrinterContext,
} from "espolar";
import type { ProjectionDecoration, ProjectionSegment } from "./types.ts";
import type {
  TypingTranspileState,
  GTSAttributeNameHintStatement,
} from "./walker.ts";

export interface MappingData {
  /** Language service purpose of the projected segment. */
  usage: ProjectionSegment["usage"];
  /** Also expose this source range to the editor, independently of segment usage. */
  decoration?: ProjectionDecoration["kind"];

  // Printer-only flags, consumed before the projection is returned.
  /** Prefer copied text over a recovery mapping at the same generated offset. */
  isRecoveryFallback?: boolean;
  /** Discard an automatic mapping. */
  skipMapping?: boolean;
  /** Both halves of a merged span already matched the source. */
  verifiedVerbatim?: boolean;
}

// TS takes the first mapping at a given start. In disjoint mode, a non-empty
// span (including a recovery fallback) suppresses any diagnostic point after it.
function mappingPriority(mapping: Readonly<Mapping<MappingData>>): number {
  if (
    mapping.data.usage === "diagnostic" &&
    mapping.generatedStart === mapping.generatedEnd
  ) {
    return 2;
  }
  return mapping.data.isRecoveryFallback ? 1 : 0;
}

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

export function matchesSource(
  source: string,
  code: string,
  mapping: Readonly<Mapping<MappingData>>,
): boolean {
  return (
    mapping.data.verifiedVerbatim ||
    source.slice(mapping.sourceStart, mapping.sourceEnd) ===
      code.slice(mapping.generatedStart, mapping.generatedEnd)
  );
}

function appendPoint(
  context: PrinterContext<MappingData>,
  usage: "completion" | "autoImport" | "diagnostic",
  sourceStart: number,
  sourceEnd = sourceStart,
) {
  context.appendMapping({ sourceStart, sourceEnd, data: { usage } });
}

export function getPrintOptions(
  source: string,
  state: TypingTranspileState,
  program: Program,
): PrintOptions<MappingData> {
  return {
    source,
    mappingMode: "disjoint",
    sortMapping: (left, right) =>
      mappingPriority(left) - mappingPriority(right),
    filterMapping: (mapping) => !mapping.data.skipMapping,
    combineMapping(left, right) {
      // Decorations must keep their own source boundaries even when the
      // adjacent text has the same mapping usage.
      if (left.data.decoration || right.data.decoration) return DO_NOT_COMBINE;
      // Equal-length replacements must stay separate.
      // Mark merged copies so we don't recheck a growing prefix on each write.
      if (
        left.data.usage === "source" &&
        right.data.usage === "source" &&
        matchesSource(source, this.code, left) &&
        matchesSource(source, this.code, right)
      ) {
        return { usage: "source", verifiedVerbatim: true };
      }
      return DO_NOT_COMBINE;
    },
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
    // espolar adds a fallback when a node has no non-empty mapped writes.
    // A Program would cover all imports, and a dummy already maps its cursor.
    getMappingData: (node) => {
      if (
        node?.type === "Program" ||
        (node?.type === "Identifier" && (node as Identifier).isDummy)
      ) {
        return { usage: "source", skipMapping: true };
      }
      return { usage: "source" };
    },
    beforeWriteNode: ({ node, context, range, isUntouched }) => {
      const fragment = state.fragments.get(node as Node);
      if (fragment) {
        const { diagnostic } = fragment;
        if (diagnostic) {
          const start = context.generatedOffset + diagnostic.offset;
          context.appendMapping({
            sourceStart: diagnostic.range[0],
            sourceEnd: diagnostic.range[1],
            generatedStart: start,
            generatedEnd: start + diagnostic.length,
            data: { usage: "diagnostic" },
          });
        }
        context.write(fragment.text);
        return false;
      }
      // Rewritten nodes can start or end in synthesized text. Keep both
      // boundaries for diagnostics spanning the node, including its children.
      if (range && !isUntouched && node.type !== "ImportDeclaration") {
        appendPoint(context, "diagnostic", range.start);
      }
    },
    afterWriteNode: ({ node, context, range, isUntouched, generatedStart }) => {
      // Report missing or invalid generated imports at the top of the file.
      if (state.diagnosticsOnTopNodes.has(node as Node)) {
        context.appendMapping({
          sourceStart: 0,
          sourceEnd: 1,
          generatedStart,
          data: { usage: "diagnostic" },
        });
      }
      if (node === state.lastImportDeclaration) {
        // TS inserts after the first line break following the last import.
        // Isolate this exact edit position from adjacent source mappings.
        const offset = range
          ? afterImport(source, range, node)
          : importStart(source, program);
        context.write("\n");
        appendPoint(context, "autoImport", offset);
      } else if (range && !isUntouched) {
        appendPoint(context, "diagnostic", range.end);
      }
    },
    printers: {
      Identifier(node, context) {
        const identifier = node as Identifier;
        const receiver = state.receivers.get(identifier);
        if (receiver) {
          // A single atom maps both the receiver alone (a 'this' mismatch)
          // and the full synthetic prefix of a non-callable member.
          context.appendMapping({
            sourceStart: receiver.range[0],
            sourceEnd: receiver.range[1],
            generatedEnd: context.generatedOffset + receiver.length,
            data: { usage: "diagnostic" },
          });
        }
        if (identifier.range && state.bindingNames.has(identifier)) {
          context.writeMapped(identifier.name, ...identifier.range);
          // Volar clamped the generated type suffix to the end of the name.
          // Keep the name itself verbatim so rename edits remain exact.
          const start = context.generatedOffset;
          context.writeNode(node.typeAnnotation);
          const end = identifier.range[1];
          context.appendMapping({
            sourceStart: end,
            sourceEnd: end,
            generatedStart: start,
            data: { usage: "diagnostic" },
          });
        } else if (identifier.isDummy && identifier.range) {
          const [start, end] = identifier.range;
          const whitespaceEnd = end + /^\s*/.exec(source.slice(end))![0].length;
          if (state.missingFinalArguments.has(identifier)) {
            // Map every cursor in the gap to the space in espolar's ", "
            // separator so the extra comma keeps its full diagnostic range.
            const cursor = context.generatedOffset - 1;
            context.appendMapping({
              sourceStart: start,
              sourceEnd: whitespaceEnd,
              generatedStart: cursor,
              generatedEnd: cursor,
              data: { usage: "completion" },
            });
            // A trailing comma is valid JS. Add another comma to make TS
            // report the missing argument on the whitespace or next character.
            const next = Math.min(end + 1, source.length);
            context.writeMapped(",", start, Math.max(next, whitespaceEnd));
          } else {
            // Every cursor in the skipped whitespace still belongs at the
            // same virtual position, e.g. just after the member dot.
            appendPoint(context, "completion", start, whitespaceEnd);
          }
        } else if (
          identifier.range &&
          state.attributeNameNodes.has(identifier)
        ) {
          context.writeMapped(
            identifier.name,
            identifier.range[0],
            identifier.range[1],
            { usage: "source", decoration: "gtsAttribute" },
          );
        } else {
          defaultPrinters.Identifier(node, context);
        }
      },
      Literal(node, context) {
        let directActionStubRange: SourceRange | undefined;
        if (state.literalFromIdentifier.has(node) && node.range) {
          // For string literals generated from identifiers, add mappings from only the content of literal
          // to the identifier, so the highlight, auto-complete, etc. will work correctly.
          const text = JSON.stringify(node.value);
          context.write('"');
          context.writeMapped(text.slice(1, -1), node.range[0], node.range[1], {
            usage: "source",
            decoration: "literalFromId",
          });
          context.write('"');
        } else if (state.attributeNameNodes.has(node) && node.range) {
          context.writeMapped(
            node.raw ?? JSON.stringify((node as EspolarAST.Literal).value),
            node.range[0],
            node.range[1],
            { usage: "source", decoration: "gtsAttribute" },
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
            {
              usage: "diagnostic",
              decoration: "directActionStub",
            },
          );
        } else {
          defaultPrinters.Literal(node, context);
        }
      },
      // @ts-expect-error This is a custom node type that don't have typing.
      // @see `GTSAttributeNameHintStatement`
      GTSAttributeNameHintStatement(
        node: GTSAttributeNameHintStatement,
        context: PrinterContext<MappingData>,
      ) {
        context.writeNode(node.object as EspolarAST.Node);
        context.write(".");
        context.writeSource(node.whiteSpaceStart, node.whiteSpaceEnd);
        context.write("// @ts-ignore\nωAttrNameHint;");
      },
      ErrorStatement(node: any, context: PrinterContext<MappingData>) {
        if (node.range) {
          context.writePreservedNode(node);
          // Keep the following character available for recovery diagnostics.
          if (node.range[1] === source.length) return;
          context.appendMapping({
            sourceStart: node.range[1],
            sourceEnd: node.range[1] + 1,
            generatedEnd: context.generatedOffset + 1,
            data: { usage: "diagnostic", isRecoveryFallback: true },
          });
        } else {
          // Emit a TS error indicate the error. This should not happen.
          context.write(
            `((_: never) => 0)(${JSON.stringify(node.error ?? "Unknown error")});`,
          );
        }
      },
    },
    experimentalGetLeftParenSourceRange: (node) => {
      const callLike = node as SimpleCallExpression | NewExpression;
      if (callLike.lParenRange) {
        return {
          start: callLike.lParenRange[0],
          end: callLike.lParenRange[1],
        };
      }
      const range = state.namedAttributeCalleeLParenRange.get(callLike.callee);
      if (range) {
        // The character after an attribute name can itself be '(' as in cost(1).
        return {
          start: range.start,
          end: Math.min(range.end, source.length),
          data: { usage: "signature" },
        };
      }
    },
  };
}
