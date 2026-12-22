import {
  LanguageClientWrapper,
  type LanguageClientConfig,
} from "monaco-languageclient/lcwrapper";
import {
  BrowserMessageReader,
  BrowserMessageWriter,
} from "vscode-languageclient/browser.js";
import type { GtsLanguageServerBrowserInitializationOptions } from "@gi-tcg/gts-language-server/browser";
import * as vscode from "vscode";
import { gtsOptions, workspaceFiles } from "./workspace.ts";

export async function startClient(
  ts7: boolean,
  status: HTMLElement,
): Promise<() => Promise<void>> {
  const features = ts7
    ? await import("@gi-tcg/gts-language-client-code/ts7")
    : undefined;
  const worker = ts7
    ? new Worker(new URL("./ts7.worker.ts", import.meta.url), {
        type: "module",
        name: "GTS TS 7.1",
      })
    : new Worker(new URL("./server.worker.ts", import.meta.url), {
        type: "module",
        name: "GTS TS 6",
      });
  const config: LanguageClientConfig = {
    languageId: "gaming-ts",
    disposeWorker: true,
    connection: {
      options: { $type: "WorkerDirect", worker },
      messageTransports: {
        reader: new BrowserMessageReader(worker),
        writer: new BrowserMessageWriter(worker),
      },
    },
    clientOptions: {
      middleware: features && {
        async provideCompletionItem(document, position, context, token, next) {
          const result = await next(document, position, context, token);
          if (document.languageId !== "gaming-ts" || !result) return result;
          const items = (Array.isArray(result) ? result : result.items).filter(
            ({ label }) =>
              features.isPublicCompletion(
                typeof label === "string" ? label : label.label,
              ),
          );
          if (Array.isArray(result)) return items;
          result.items = items;
          return result;
        },
      },
      documentSelector: ts7 ? ["gaming-ts", "typescript"] : ["gaming-ts"],
      workspaceFolder: {
        index: 0,
        name: "workspace",
        uri: vscode.Uri.file("/workspace"),
      },
      initializationOptions: ts7
        ? { runExternalCode: true }
        : ({
            tsdkUrl: new URL(import.meta.env.BASE_URL + "ts6", location.href)
              .href,
            fs: workspaceFiles(),
            inlineGtsConfig: gtsOptions,
          } satisfies GtsLanguageServerBrowserInitializationOptions),
    },
    registerFeatures: ts7
      ? [
          {
            // The static selector already syncs both languages. Registering a second
            // time would apply every incremental edit twice.
            fillClientCapabilities(caps) {
              caps.textDocument!.synchronization!.dynamicRegistration = false;
            },
            initialize() {},
            clear() {},
            getState: () => ({ kind: "static" }),
          },
        ]
      : [],
  };
  const client = new LanguageClientWrapper(config);
  const subscriptions = features?.registerTs7Features(vscode) ?? [];
  let disposed = false;
  const stop = async () => {
    if (disposed) return;
    disposed = true;
    worker.onerror = null;
    subscriptions.forEach((sub) => sub.dispose());
    try {
      await client.dispose();
    } finally {
      worker.terminate();
    }
  };

  let fail: (error: Error) => void;
  const failure = new Promise<never>((_, reject) => {
    fail = reject;
  });
  worker.onerror = (event) => fail(new Error(event.message));
  const ready = new Promise<void>((resolve) => {
    if (ts7) {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = ({ data }) => {
        if (data.ready) resolve();
        else fail(new Error(data.error));
      };
      worker.postMessage(null, [port2]);
      subscriptions.push(
        { dispose: () => port1.close() },
        vscode.workspace.onDidSaveTextDocument((doc) => {
          if (
            doc.uri.scheme === "file" &&
            doc.uri.path.startsWith("/workspace/")
          ) {
            port1.postMessage({ [doc.uri.path]: doc.getText() });
          }
        }),
      );
    } else {
      resolve();
    }
  });
  status.textContent = ts7
    ? "Loading TypeScript 7.1…"
    : "Loading TypeScript 6…";
  let fallback: (() => Promise<void>) | undefined;
  async function recover(error: unknown) {
    if (disposed) return;
    console.error(error);
    status.title = String(error);
    await stop().catch(console.error);
    if (ts7) {
      fallback = await startClient(false, status);
      status.textContent += " (7.1 unavailable)";
    } else {
      status.textContent = "Language server unavailable";
    }
  }
  try {
    await Promise.race([ready.then(() => client.start()), failure]);
    status.textContent = ts7 ? "TypeScript 7.1 · WASM" : "TypeScript 6 · Volar";
    void failure.catch(recover);
  } catch (error) {
    await recover(error);
  }
  return async (): Promise<void> => (fallback ? fallback() : stop());
}
