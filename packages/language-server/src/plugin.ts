import {
  GtsTranspilerError,
  projectGts,
  type ProjectionDecoration,
} from "@gi-tcg/gts-transpiler";
import type {
  CompletionList,
  Connection,
  Diagnostic,
  Position,
  Range,
  SignatureHelp,
  LanguageServicePlugin,
  TextDocumentIdentifier,
} from "@volar/language-server";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";
import { isPublicCompletion } from "./completion.ts";

interface Analysis {
  decorations: ProjectionDecoration[];
  diagnostics: Diagnostic[];
}

// All offsets already refer to the original document. TS 7 owns the virtual
// file and its mappings. Volar only needs the immutable source snapshot.
function analyze(document: TextDocument): Analysis {
  const result: Analysis = { decorations: [], diagnostics: [] };
  if (
    document.languageId !== "gaming-ts" &&
    !URI.parse(document.uri).path.endsWith(".gts")
  )
    return result;
  try {
    result.decorations = projectGts(
      document.getText(),
      URI.parse(document.uri).fsPath,
      { typeCheckingOnly: false },
    ).decorations;
  } catch (error) {
    if (!(error instanceof GtsTranspilerError)) throw error;
    const position = (loc?: { line: number; column: number }) =>
      document.positionAt(
        loc
          ? document.offsetAt({ line: loc.line - 1, character: loc.column })
          : 0,
      );
    result.diagnostics.push({
      source: "gts",
      code: 1,
      severity: 1,
      message: error.message,
      range: {
        start: position(error.position?.start),
        end: position(error.position?.end),
      },
    });
  }
  return result;
}

export interface TypeScriptQueries {
  completions(
    document: TextDocument,
    position: Position,
  ): Promise<CompletionList | undefined>;
  signatureHelp(
    document: TextDocument,
    position: Position,
  ): Promise<SignatureHelp | undefined>;
  reportsDiagnostic(
    document: TextDocument,
    diagnostic: Diagnostic,
  ): Promise<boolean | undefined>;
  dispose(): Promise<void>;
}

export function createGtsService(
  connection: Connection,
  queries: TypeScriptQueries,
): LanguageServicePlugin {
  return {
    name: "gaming-ts",
    capabilities: {
      codeLensProvider: {},
      diagnosticProvider: {
        interFileDependencies: false,
        workspaceDiagnostics: false,
      },
      completionProvider: { triggerCharacters: [":"] },
      signatureHelpProvider: { triggerCharacters: [" "] },
    },
    create(context) {
      const cache = new WeakMap<TextDocument, Analysis>();
      function get(document: TextDocument) {
        let entry = cache.get(document);
        if (!entry) {
          entry = analyze(document);
          cache.set(document, entry);
        }
        return entry;
      }

      const request = connection.onRequest(
        "gamingTs/attributeRanges",
        ({ textDocument }: { textDocument: TextDocumentIdentifier }) => {
          const attributes: Range[] = [];
          const unquotedStringLiterals: Range[] = [];
          const uri = URI.parse(textDocument.uri);
          const script = context.language.scripts.get(uri);
          if (!script) return { attributes, unquotedStringLiterals };
          const document = context.documents.get(
            script.id,
            script.languageId,
            script.snapshot,
          );
          for (const { kind, start, end } of get(document).decorations) {
            if (kind === "directActionStub" || start >= end) continue;
            const ranges =
              kind === "gtsAttribute" ? attributes : unquotedStringLiterals;
            ranges.push({
              start: document.positionAt(start),
              end: document.positionAt(end),
            });
          }
          return { attributes, unquotedStringLiterals };
        },
      );

      return {
        dispose() {
          request.dispose();
        },
        async provideDiagnostics(document) {
          const { diagnostics } = get(document);
          // The content mapper also reports parse errors for tsc and the TS LS.
          if (
            diagnostics.length &&
            (await queries.reportsDiagnostic(document, diagnostics[0]))
          )
            return [];
          return diagnostics;
        },
        async provideCompletionItems(document, position, context) {
          if (context.triggerCharacter !== ":") return;
          const list = await queries.completions(document, position);
          if (list)
            list.items = list.items.filter(({ label }) =>
              isPublicCompletion(label),
            );
          return list;
        },
        provideSignatureHelp(document, position, context) {
          if (context.triggerCharacter !== " ") return;
          const offset = document.offsetAt(position);
          if (
            !get(document).decorations.some(
              ({ kind, end }) => kind === "gtsAttribute" && end + 1 === offset,
            )
          )
            return;
          return queries.signatureHelp(document, position);
        },
        provideCodeLenses(document) {
          return get(document)
            .decorations.filter(({ kind }) => kind === "directActionStub")
            .map(({ start, end }) => ({
              range: {
                start: document.positionAt(start),
                end: document.positionAt(end),
              },
              command: { title: "~action", command: "" },
            }));
        },
      };
    },
  };
}
