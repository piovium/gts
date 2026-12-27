import { MonacoLanguageClient } from "monaco-languageclient";
import {
  BrowserMessageReader,
  BrowserMessageWriter,
} from "vscode-languageclient/browser.js";
import * as vscode from "vscode";
import { completionMiddleware } from "@gi-tcg/gts-language-client-code/completion";
import {
  registerDecorations,
  type DecorationOptions,
} from "@gi-tcg/gts-language-client-code/decoration";

function createClient(
  worker: Worker,
  name: string,
  documentSelector: string[],
  initializationOptions?: object,
) {
  return new MonacoLanguageClient({
    name,
    messageTransports: {
      reader: new BrowserMessageReader(worker),
      writer: new BrowserMessageWriter(worker),
    },
    clientOptions: {
      documentSelector,
      middleware: completionMiddleware,
      workspaceFolder: {
        index: 0,
        name: "workspace",
        uri: vscode.Uri.file("/workspace"),
      },
      initializationOptions,
    },
  });
}

export async function startClient(
  status: HTMLElement,
  options?: DecorationOptions,
): Promise<() => Promise<void>> {
  const tsWorker = new Worker(
    new URL("./ls-workers/ts.worker.ts", import.meta.url),
    {
      type: "module",
      name: "TypeScript Native",
    },
  );
  const gtsWorker = new Worker(
    new URL("./ls-workers/gts.worker.ts", import.meta.url),
    {
      type: "module",
      name: "GamingTS",
    },
  );
  const tsClient = createClient(
    tsWorker,
    "TypeScript",
    ["gaming-ts", "typescript"],
    {
      runExternalCode: true,
    },
  );
  const gtsClient = createClient(gtsWorker, "GamingTS", ["gaming-ts"]);
  tsClient.registerFeature({
    // The static selector already synchronizes both languages.
    fillClientCapabilities(caps) {
      caps.textDocument!.synchronization!.dynamicRegistration = false;
    },
    initialize() {},
    clear() {},
    getState: () => ({ kind: "static" }),
  });

  let disposed = false;
  let decorations: vscode.Disposable[] = [];
  async function stop() {
    if (disposed) return;
    disposed = true;
    for (const decoration of decorations) decoration.dispose();
    await Promise.allSettled([gtsClient.dispose(), tsClient.dispose()]);
    gtsWorker.terminate();
    tsWorker.terminate();
  }
  function fail(error: unknown) {
    if (disposed) return;
    status.textContent = "Language server unavailable";
    status.title = String(error);
    void stop();
  }
  tsWorker.onerror = gtsWorker.onerror = (event) => fail(event.message);
  status.textContent = "Loading TypeScript 7.1…";
  try {
    await tsClient.start();
    gtsClient.onRequest("gamingTs/typescriptApiConnection", () =>
      tsClient.sendRequest<{ pipe: string }>(
        "typescript/initializeAPIConnection",
      ),
    );
    await gtsClient.start();
    if (!disposed) {
      decorations = registerDecorations(vscode, gtsClient, options);
      status.textContent = "TypeScript 7.1 · WASM + GamingTS";
    }
  } catch (error) {
    fail(error);
  }
  return stop;
}
