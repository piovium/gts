import type {
  CodeLens,
  DidOpenTextDocumentParams,
  DidChangeTextDocumentParams,
  DidCloseTextDocumentParams,
  CompletionItem,
  CompletionList,
  InitializeParams,
  InitializeResult,
  SemanticTokens,
  SemanticTokensLegend,
  TextDocumentPositionParams,
  Range,
} from "@volar/language-service-v3";
import type { Message, RequestMessage, ResponseMessage } from "vscode-jsonrpc";
import { URI } from "vscode-uri";
import { GtsDocuments } from "./ts7/documents.ts";
import { extendLegend, mergeTokens } from "./ts7/tokens.ts";
import { isPublicCompletion } from "./completion.ts";

function filterCompletions(result: CompletionList | CompletionItem[] | null) {
  if (!result) return result;
  const items = (Array.isArray(result) ? result : result.items).filter(
    ({ label }) => isPublicCompletion(label),
  );
  return Array.isArray(result) ? items : { ...result, items };
}

interface FeatureParams extends TextDocumentPositionParams {
  range?: Range;
  context?: { triggerKind: number; triggerCharacter?: string };
  partialResultToken?: string | number;
}

type Id = string | number;
type Result = ResponseMessage["result"];
type Transform = (result: Result) => Result | Promise<Result>;

export interface Ts7Bridge {
  fromClient(message: Message): void;
  fromServer(message: unknown): void;
  dispose(): void;
}

// Keep the original JSON-RPC ids and envelopes, including server requests,
// progress and cancellation. Only inspect the responses we augment.
export function createTs7Bridge(
  toServer: (message: Message) => void,
  toClient: (message: Message) => void,
): Ts7Bridge {
  const documents = new GtsDocuments();
  const pending = new Map<Id, Transform>();
  let legend: SemanticTokensLegend;
  const nativeMethods = new Set<string>();
  const addedTriggers = new Map<string, string>();

  function initialize({ capabilities }: InitializeResult) {
    const tokens = capabilities.semanticTokensProvider;
    if (capabilities.codeLensProvider)
      nativeMethods.add("textDocument/codeLens");
    if (tokens?.full) nativeMethods.add("textDocument/semanticTokens/full");
    if (tokens?.range) nativeMethods.add("textDocument/semanticTokens/range");
    legend = extendLegend(tokens?.legend);
    // TS result ids describe the original delta stream, never our merged data.
    capabilities.semanticTokensProvider = { legend, full: true, range: true };
    capabilities.codeLensProvider ??= {};
    for (const [method, provider, char] of [
      ["textDocument/completion", capabilities.completionProvider, ":"],
      ["textDocument/signatureHelp", capabilities.signatureHelpProvider, " "],
    ] as const) {
      if (!provider) continue;
      const triggers = (provider.triggerCharacters ??= []);
      if (!triggers.includes(char)) {
        triggers.push(char);
        addedTriggers.set(method, char);
      }
    }
  }

  function request(message: RequestMessage) {
    const { method, id, params } = message;
    if (method === "textDocument/didOpen") {
      documents.open((params as DidOpenTextDocumentParams).textDocument);
    } else if (method === "textDocument/didChange") {
      documents.change(params as DidChangeTextDocumentParams);
    } else if (method === "textDocument/didClose") {
      documents.close((params as DidCloseTextDocumentParams).textDocument.uri);
    } else if (method === "$/cancelRequest") {
      pending.delete((params as { id: Id }).id);
    }
    if (id == null) return toServer(message);
    if (method === "initialize") {
      const { capabilities } = params as InitializeParams;
      // GTS offsets are UTF-16, even when the client prefers a different encoding.
      if (capabilities.general)
        capabilities.general.positionEncodings = ["utf-16"];
      const text = capabilities.textDocument;
      for (const feature of [
        text?.semanticTokens,
        text?.codeLens,
        text?.completion,
        text?.signatureHelp,
      ]) {
        if (feature) feature.dynamicRegistration = false;
      }
      pending.set(id, (result) => {
        initialize(result as InitializeResult);
        return result;
      });
      return toServer(message);
    }
    const feature = params as FeatureParams | undefined;
    const uri = feature?.textDocument?.uri;
    const doc = uri && documents.get(uri);
    // A static trigger applies to the entire client selector. Avoid sending
    // GTS-only triggers on every space or colon typed in ordinary TS files.
    const added = addedTriggers.get(method);
    if (!doc && added && feature?.context?.triggerCharacter === added) {
      return void respond({ jsonrpc: "2.0", id, result: null });
    }
    if (!doc || !feature) return toServer(message);
    if (
      method === "textDocument/completion" ||
      method === "textDocument/signatureHelp"
    ) {
      const completion = method === "textDocument/completion";
      if (feature.context?.triggerCharacter === (completion ? ":" : " ")) {
        // The virtual member dot / opening parenthesis is already present.
        // TS does not recognize the original DSL character as a trigger.
        feature.context = { ...feature.context, triggerKind: 1 };
        delete feature.context.triggerCharacter;
      }
      if (completion) {
        delete feature.partialResultToken;
        pending.set(id, (result) =>
          filterCompletions(result as CompletionList | CompletionItem[] | null),
        );
      }
    } else if (
      method === "textDocument/codeLens" ||
      method === "textDocument/semanticTokens/full" ||
      method === "textDocument/semanticTokens/range"
    ) {
      // Capture the matching source snapshot before a subsequent didChange.
      const target = URI.parse(uri);
      delete feature.partialResultToken;
      if (method === "textDocument/codeLens") {
        const lenses = documents.service.getCodeLenses(target);
        pending.set(id, async (result) => [
          ...((result as CodeLens[] | null) ?? []),
          ...(await lenses),
        ]);
      } else {
        const tokens = documents.service.getSemanticTokens(
          target,
          feature.range,
          legend,
        );
        pending.set(id, async (result) =>
          mergeTokens(result as SemanticTokens | null, await tokens),
        );
      }
      if (!nativeMethods.has(method)) {
        void respond({ jsonrpc: "2.0", id, result: null });
        return;
      }
    }
    toServer(message);
  }

  async function respond(message: ResponseMessage) {
    const { id, result, error } = message;
    if (id == null || !pending.has(id)) return toClient(message);
    const transform = pending.get(id)!;
    pending.delete(id);
    if (!error) {
      try {
        message.result = await transform(result);
      } catch (err) {
        console.error("GamingTS language service failed", err);
      }
    }
    toClient(message);
  }

  return {
    fromClient(message) {
      if ("method" in message) request(message as RequestMessage);
      else toServer(message);
    },
    fromServer(message) {
      if (!message || typeof message !== "object" || !("jsonrpc" in message))
        return;
      if ("method" in message) toClient(message as Message);
      else void respond(message as ResponseMessage);
    },
    dispose() {
      pending.clear();
      documents.dispose();
    },
  };
}
