import "@codingame/monaco-vscode-theme-defaults-default-extension";
import getKeybindingsServiceOverride from "@codingame/monaco-vscode-keybindings-service-override";
import * as monaco from "@codingame/monaco-vscode-editor-api";
import getBulkEditServiceOverride from "@codingame/monaco-vscode-bulk-edit-service-override";
import {
  RegisteredFileSystemProvider,
  RegisteredMemoryFile,
  registerFileSystemOverlay,
} from "@codingame/monaco-vscode-files-service-override";
import {
  MonacoVscodeApiWrapper,
  type MonacoVscodeApiConfig,
} from "monaco-languageclient/vscodeApiWrapper";
import {
  useWorkerFactory,
  Worker as WorkerConfig,
} from "monaco-languageclient/workerFactory";
import editorWorker from "@codingame/monaco-vscode-editor-api/esm/vs/editor/editor.worker.js?worker&url";
import textMateWorker from "@codingame/monaco-vscode-textmate-service-override/worker?worker&url";
import * as vscode from "vscode";
import { sourceFiles, workspaceFiles } from "./workspace.ts";
import { startClient } from "./client.ts";
import GTS_LANGUAGE_CONFIG from "gamingts-vscode/language-configuration?raw";
import GTS_SYNTAXES from "gamingts-vscode/syntaxes?raw";
import type { RegisterLocalProcessExtensionResult } from "@codingame/monaco-vscode-api/extensions";
import { registerDecorations } from "@gi-tcg/gts-language-client-code/decoration";

const GTS_LANGUAGE_ID = "gaming-ts";
const setupVscodeApiConfig = (): MonacoVscodeApiConfig => {
  const extensionFilesOrContents = new Map<string, string | URL>();
  extensionFilesOrContents.set(
    "/workspace/language-configuration.json",
    GTS_LANGUAGE_CONFIG,
  );
  extensionFilesOrContents.set(
    "/workspace/GamingTS.tmLanguage.json",
    GTS_SYNTAXES,
  );

  return {
    $type: "extended",
    viewsConfig: {
      $type: "EditorService",
    },
    workspaceConfig: {
      workspaceProvider: {
        trusted: true,
        workspace: { folderUri: vscode.Uri.file("/workspace") },
        open: async () => false,
      },
    },
    serviceOverrides: {
      ...getKeybindingsServiceOverride(),
      ...getBulkEditServiceOverride(),
    },
    userConfiguration: {
      json: JSON.stringify({
        "workbench.colorTheme": "Default Dark Modern",
        "editor.guides.bracketPairsHorizontal": "active",
        "editor.wordBasedSuggestions": "off",
        "editor.experimental.asyncTokenization": true,
      }),
    },
    monacoWorkerFactory: () =>
      useWorkerFactory({
        workerLoaders: {
          editorWorkerService: () =>
            new WorkerConfig(editorWorker, { type: "module" }),
          TextMateWorker: () =>
            new WorkerConfig(textMateWorker, { type: "module" }),
        },
      }),
    extensions: [
      {
        config: {
          name: "gts-monaco",
          publisher: "Guyutongxue",
          version: "0.0.0",
          engines: {
            vscode: "*",
          },
          contributes: {
            languages: [
              {
                id: GTS_LANGUAGE_ID,
                extensions: [".gts"],
                aliases: ["GamingTS", "gaming-ts", "gts"],
                configuration: "/workspace/language-configuration.json",
              },
            ],
            grammars: [
              {
                language: GTS_LANGUAGE_ID,
                scopeName: "source.gts",
                path: "/workspace/GamingTS.tmLanguage.json",
              },
            ],
            semanticTokenModifiers: [
              {
                id: "gtsAttribute",
                description: "Attribute name for GamingTS",
              },
            ],
            semanticTokenScopes: [
              {
                language: GTS_LANGUAGE_ID,
                scopes: {
                  "*.gtsAttribute": ["emphasis"],
                },
              },
            ],
          },
        },
        filesOrContents: extensionFilesOrContents,
      },
    ],
  };
};

export async function setupEditor(container: HTMLElement) {
  const ts7 = new URLSearchParams(location.search).get("ts") === "7";
  const toggle = document.getElementById("switch") as HTMLAnchorElement;
  toggle.href = ts7 ? "?ts=6" : "?ts=7";
  toggle.textContent = ts7 ? "Use TS 6" : "Try TS 7.1";

  const files = new RegisteredFileSystemProvider(false);
  for (const [path, text] of Object.entries(workspaceFiles())) {
    files.registerFile(new RegisteredMemoryFile(monaco.Uri.file(path), text));
  }
  const overlay = registerFileSystemOverlay(1, files);
  const config = setupVscodeApiConfig();
  config.viewsConfig.openEditorFunc = async (ref) => {
    editor.setModel(ref.object.textEditorModel);
    return editor;
  };
  const wrapper = new MonacoVscodeApiWrapper(config);
  await wrapper.start();
  const extension = wrapper.getExtensionRegisterResult(
    "gts-monaco",
  ) as RegisterLocalProcessExtensionResult;
  const decorations = registerDecorations(await extension.getApi());
  monaco.languages.register({ id: "typescript", extensions: [".ts"] });
  const editor = monaco.editor.create(container, {
    model: null,
    automaticLayout: true,
    minimap: { enabled: false },
    wordBasedSuggestions: "off",
  });
  const tabs = document.getElementById("files")!;
  const models: monaco.editor.ITextModel[] = [];
  for (const [path, text] of Object.entries(sourceFiles)) {
    const language = path.endsWith(".gts") ? GTS_LANGUAGE_ID : "typescript";
    const model = monaco.editor.createModel(
      text,
      language,
      monaco.Uri.file(path),
    );
    models.push(model);
    const button = document.createElement("button");
    button.textContent = path.split("/").at(-1)!;
    button.onclick = () => {
      editor.setModel(model);
      editor.focus();
    };
    editor.onDidChangeModel(() => {
      button.toggleAttribute("aria-current", editor.getModel() === model);
    });
    tabs.append(button);
  }
  editor.setModel(models[0]);
  editor.focus();
  const stop = await startClient(ts7, document.getElementById("status")!);
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return;
    void stop();
    editor.dispose();
    models.forEach((model) => model.dispose());
    decorations.forEach((sub) => sub.dispose());
    overlay.dispose();
  });
}
