import {
  GtsTranspilerError,
  projectGts,
  type ProjectionDecoration,
} from "@gi-tcg/gts-transpiler";
import type {
  CompletionList,
  Diagnostic,
  Position,
  SignatureHelp,
  LanguageServicePlugin,
  SemanticToken,
  SemanticTokensLegend,
} from "@volar/language-server";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";
import { isPublicCompletion } from "./completion.ts";

const legend: SemanticTokensLegend = {
  tokenTypes: ["method", "string"],
  tokenModifiers: ["gtsAttribute"],
};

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
  connect(): Promise<void>;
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
  queries: TypeScriptQueries,
): LanguageServicePlugin {
  return {
    name: "gaming-ts",
    capabilities: {
      semanticTokensProvider: { legend },
      codeLensProvider: {},
      diagnosticProvider: {
        interFileDependencies: false,
        workspaceDiagnostics: false,
      },
      completionProvider: { triggerCharacters: [":"] },
      signatureHelpProvider: { triggerCharacters: [" "] },
    },
    create() {
      const cache = new WeakMap<TextDocument, Analysis>();
      function get(document: TextDocument) {
        let entry = cache.get(document);
        if (!entry) {
          entry = analyze(document);
          cache.set(document, entry);
        }
        return entry;
      }

      return {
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
        provideDocumentSemanticTokens(document, range, legend) {
          const tokens: SemanticToken[] = [];
          const from = document.offsetAt(range.start);
          const to = document.offsetAt(range.end);
          const text = document.getText();
          const method = legend.tokenTypes.indexOf("method");
          const string = legend.tokenTypes.indexOf("string");
          const modifier = legend.tokenModifiers.indexOf("gtsAttribute");
          for (const { kind, start, end } of get(document).decorations) {
            if (
              kind === "directActionStub" ||
              end <= from ||
              start >= to ||
              start >= end
            )
              continue;
            const attr = kind === "gtsAttribute";
            const quoted = text[start] === '"' || text[start] === "'";
            const { line, character } = document.positionAt(start);
            tokens.push([
              line,
              character,
              end - start,
              attr && !quoted ? method : string,
              attr && modifier >= 0 ? 1 << modifier : 0,
            ]);
          }
          return tokens;
        },
      };
    },
  };
}
