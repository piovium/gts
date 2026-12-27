import type { ExtensionAPI } from "typescript/vscode";
import type { CompletionItem } from "vscode";
import type { CompletionMiddleware } from "vscode-languageclient";

function isVisible({ label }: Pick<CompletionItem, "label">) {
  const name = typeof label === "string" ? label : label.label;
  return !name.startsWith("__gts_");
}

function filterCompletions<
  T extends Pick<CompletionItem, "label">,
  L extends { items: T[] },
>(result: T[] | L) {
  if (Array.isArray(result)) {
    return result.filter(isVisible);
  }
  return {
    ...result,
    items: result.items.filter(isVisible),
  };
}

export const completionMiddleware = {
  async provideCompletionItem(document, position, context, token, next) {
    const result = await next(document, position, context, token);
    if (!result || document.languageId !== "gaming-ts") {
      return result;
    }
    return filterCompletions(result);
  },
} satisfies CompletionMiddleware;

export function registerCompletionMiddleware(
  api: Pick<ExtensionAPI, "registerLspMiddleware">,
) {
  return api.registerLspMiddleware(
    "textDocument/completion",
    (result, { params }) => {
      const path = params.textDocument.uri.split(/[?#]/, 1)[0];
      if (!result || !path.endsWith(".gts")) {
        return result;
      }
      return filterCompletions(result);
    },
  );
}
