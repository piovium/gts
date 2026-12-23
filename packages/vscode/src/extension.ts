import * as vscode from "vscode";
import { LanguageClient, TransportKind } from "vscode-languageclient/node.js";
import type { ExtensionAPI, TypeScriptSDK } from "typescript/vscode";

async function registerTypeScript(context: vscode.ExtensionContext) {
  if (
    !vscode.workspace
      .getConfiguration("js/ts")
      .get("contentMappers.enabled", true)
  ) {
    return () => null;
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
    return () => null;
  }

  const first = Promise.withResolvers<TypeScriptSDK>();
  let latest: TypeScriptSDK | undefined;
  context.subscriptions.push(
    api.onLanguageServerInitialized((sdk) => {
      latest = sdk;
      first.resolve(sdk);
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
    const sdk = latest ?? (await first.promise);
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
    { documentSelector: [{ language: "gaming-ts" }] },
  );
  context.subscriptions.push(
    client,
    client.onRequest("gamingTs/typescriptApiConnection", getConnection),
    vscode.commands.registerCommand("gaming-ts.restart-server", async () => {
      if (
        vscode.extensions.getExtension("TypeScriptTeam.native-preview")
          ?.isActive
      ) {
        await vscode.commands.executeCommand(
          "typescript.native-preview.restart",
        );
      }
      await client.restart();
    }),
  );
  await client.start();
}
