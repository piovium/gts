import * as vscode from "vscode";
import type { ExtensionAPI } from "typescript/vscode";
import { isPublicCompletion } from "@gi-tcg/gts-language-server/completion";
import { registerTs7Features } from "@gi-tcg/gts-language-client-code/ts7";

function nativeEnabled() {
  const config = vscode.workspace.getConfiguration();
  const current = config.inspect<boolean>("js/ts.experimental.useTsgo");
  const legacy = config.inspect<boolean>("typescript.experimental.useTsgo");
  return (
    current?.workspaceFolderValue ??
    legacy?.workspaceFolderValue ??
    current?.workspaceValue ??
    legacy?.workspaceValue ??
    current?.globalValue ??
    legacy?.globalValue ??
    false
  );
}

export async function activateNative(context: vscode.ExtensionContext) {
  if (!nativeEnabled()) return false;
  const extension = vscode.extensions.getExtension<ExtensionAPI | undefined>(
    "TypeScriptTeam.native-preview",
  );
  if (!extension) return false;
  if (
    !vscode.workspace
      .getConfiguration("js/ts")
      .get("contentMappers.enabled", true)
  ) {
    return true;
  }
  const api = await extension.activate();
  if (!api?.registerContentMappers) {
    void vscode.window.showWarningMessage(
      "GamingTS requires TypeScript 7.1 content mapper support.",
    );
    return true;
  }
  context.subscriptions.push(
    api.registerContentMappers(context.extension.id, [
      {
        extensions: [".gts"],
        inferredProjectContribution: {
          manifest: {
            name: "@gi-tcg/gts-content-mapper",
            version: context.extension.packageJSON.version,
            cwd: context.extensionUri,
            exec: ["node", "dist/mapper.js"],
            dynamicConfig: true,
            extensions: [".gts"],
          },
        },
      },
    ]),
  );
  const { LanguageClient, TransportKind } = await import("@volar/vscode/node");
  const client = new LanguageClient(
    "gts-dsl",
    "GamingTS Language Server",
    {
      module: vscode.Uri.joinPath(context.extensionUri, "dist", "dsl.js")
        .fsPath,
      transport: TransportKind.ipc,
    },
    {
      documentSelector: [{ language: "gaming-ts" }],
      initializationOptions: { nativeTypeScript: true },
    },
  );
  context.subscriptions.push(client);
  await client.start();
  context.subscriptions.push(
    vscode.commands.registerCommand("gaming-ts.restart-server", async () => {
      await vscode.commands.executeCommand("typescript.native-preview.restart");
      await client.restart();
    }),
    ...registerTs7Features(vscode, async (uri) => {
      const { data } = await client.sendRequest<{ data: number[] }>(
        "textDocument/semanticTokens/full",
        { textDocument: { uri } },
      );
      return {
        data,
        ...client.initializeResult!.capabilities.experimental.gtsLegend,
      };
    }),
  );
  if (api.registerLspMiddleware) {
    context.subscriptions.push(
      api.registerLspMiddleware(
        "textDocument/completion",
        (result, { params }) => {
          if (!result || !params.textDocument.uri.endsWith(".gts"))
            return result;
          const items = (Array.isArray(result) ? result : result.items).filter(
            ({ label }) => isPublicCompletion(label),
          );
          return Array.isArray(result) ? items : { ...result, items };
        },
      ),
    );
  }
  return true;
}
