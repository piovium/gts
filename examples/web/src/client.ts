import { requestApiConnection } from "./api-connection.ts";
import { MonacoLanguageClient } from "monaco-languageclient";
import {
  BrowserMessageReader,
  BrowserMessageWriter,
} from "vscode-languageclient/browser.js";
import * as vscode from "vscode";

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
): Promise<() => Promise<void>> {
  const tsWorker = new Worker(new URL("./ts7.worker.ts", import.meta.url), {
    type: "module",
    name: "TypeScript 7.1",
  });
  const dslWorker = new Worker(new URL("./server.worker.ts", import.meta.url), {
    type: "module",
    name: "GamingTS",
  });
  const ts = createClient(tsWorker, "TypeScript", ["gaming-ts", "typescript"], {
    runExternalCode: true,
  });
  const dsl = createClient(dslWorker, "GamingTS", ["gaming-ts"]);
  ts.registerFeature({
    // The static selector already synchronizes both languages.
    fillClientCapabilities(caps) {
      caps.textDocument!.synchronization!.dynamicRegistration = false;
    },
    initialize() {},
    clear() {},
    getState: () => ({ kind: "static" }),
  });

  const { port1: control, port2 } = new MessageChannel();
  const save = vscode.workspace.onDidSaveTextDocument((doc) => {
    if (doc.uri.scheme === "file" && doc.uri.path.startsWith("/workspace/")) {
      control.postMessage({ [doc.uri.path]: doc.getText() });
    }
  });
  let disposed = false;
  async function stop() {
    if (disposed) return;
    disposed = true;
    save.dispose();
    control.close();
    await Promise.allSettled([dsl.dispose(), ts.dispose()]);
    dslWorker.terminate();
    tsWorker.terminate();
  }
  function fail(error: unknown) {
    if (disposed) return;
    status.textContent = "Language server unavailable";
    status.title = String(error);
    void stop();
  }
  const ready = new Promise<void>((resolve, reject) => {
    const onError = (reason: unknown) => {
      reject(reason);
      fail(reason);
    };
    tsWorker.onerror = dslWorker.onerror = (event) => onError(event.message);
    control.onmessage = ({ data }) => {
      if (data.ready) resolve();
      else onError(data.error);
    };
  });
  status.textContent = "Loading TypeScript 7.1…";
  tsWorker.postMessage(null, [port2]);
  try {
    await ready;
    await ts.start();
    dsl.onRequest("gamingTs/typescriptApiConnection", () =>
      requestApiConnection(control),
    );
    await dsl.start();
    if (!disposed) status.textContent = "TypeScript 7.1 · WASM + GamingTS";
  } catch (error) {
    fail(error);
  }
  return stop;
}
