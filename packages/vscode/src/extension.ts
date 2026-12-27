import * as vscode from "vscode";
import { LanguageClient, TransportKind } from "vscode-languageclient/node.js";
import type { ExtensionAPI, TypeScriptSDK } from "typescript/vscode";
import { registerCompletionMiddleware } from "@gi-tcg/gts-language-client-code/completion";
import { registerDecorations } from "@gi-tcg/gts-language-client-code/decoration";

async function registerTypeScript(context: vscode.ExtensionContext) {
  if (
    !vscode.workspace
      .getConfiguration("js/ts")
      .get("contentMappers.enabled", true)
  ) {
    return;
  }
  const extension = vscode.extensions.getExtension<ExtensionAPI | undefined>(
    "TypeScriptTeam.native-preview",
  );
  const api = await extension?.activate().then(
    (api) => api,
    (error) => {
      console.error(error);
      return undefined;
    },
  );
  if (!api?.registerContentMappers || !api.onLanguageServerInitialized) {
    void vscode.window.showWarningMessage(
      "Enable TypeScript 7.1 Native Preview for type-aware GamingTS features.",
    );
    return;
  }

  if (typeof api.registerLspMiddleware === "function") {
    context.subscriptions.push(registerCompletionMiddleware(api));
  }
  let latest: TypeScriptSDK | undefined;
  context.subscriptions.push(
    api.onLanguageServerInitialized((sdk) => {
      latest = sdk;
    }),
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
  return async () => {
    const sdk = latest;
    if (!sdk) return null;
    if (!sdk.packageJsonPath) {
      throw new Error(
        "Select a TypeScript 7.1 installation with its API package.",
      );
    }
    return {
      pipe: await sdk.initializeAPIConnection(),
      packageJsonPath: sdk.packageJsonPath,
    };
  };
}

export async function activate(context: vscode.ExtensionContext) {
  if (!vscode.workspace.isTrusted) return;
  const getConnection = await registerTypeScript(context);
  const client = new LanguageClient(
    "gts-dsl",
    "GamingTS Language Server",
    {
      module: vscode.Uri.joinPath(context.extensionUri, "dist", "server.js")
        .fsPath,
      transport: TransportKind.ipc,
    },
    {
      documentSelector: [{ language: "gaming-ts" }],
      // Pure-GTS completion no need for filtering
      // middleware: completionMiddleware,
    },
  );
  let decorations: vscode.Disposable | undefined;
  function configureDecorations() {
    decorations?.dispose();
    const config = vscode.workspace.getConfiguration("gamingTs.decorations");
    decorations = vscode.Disposable.from(
      ...registerDecorations(vscode, client, {
        attributes: config.get("attributes", true),
        unquotedStringLiterals: config.get("unquotedStringLiterals", true),
        elementIcons: config.get("elementIcons", true),
      }),
    );
  }
  context.subscriptions.push(
    client,
    client.onRequest(
      "gamingTs/typescriptApiConnection",
      getConnection ?? (() => null),
    ),
    vscode.commands.registerCommand("gaming-ts.restart-server", async () => {
      if (getConnection) {
        await vscode.commands.executeCommand(
          "typescript.native-preview.restart",
        );
      }
      await client.restart();
      configureDecorations();
    }),
  );
  await client.start();
  configureDecorations();
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("gamingTs.decorations")) {
        configureDecorations();
      }
    }),
    { dispose: () => decorations?.dispose() },
  );
}
