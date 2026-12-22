import { projectGts, type ProjectionDecoration } from "@gi-tcg/gts-transpiler";
import type * as vscode from "vscode";

export function isPublicCompletion(label: string): boolean {
  return (
    !label.startsWith("__gts_") &&
    !label.startsWith("~") &&
    label !== "ωAttrNameHint"
  );
}

// Content mapper metadata is local to the TS process. Keep one projection
// per open document version for the GTS-only UI, independent of LSP edits.
export function registerTs7Features(api: typeof vscode): vscode.Disposable[] {
  const cache = new WeakMap<
    vscode.TextDocument,
    {
      version: number;
      decorations: ProjectionDecoration[];
    }
  >();
  function decorations(document: vscode.TextDocument) {
    const entry = cache.get(document);
    if (entry?.version === document.version) return entry.decorations;
    let result: ProjectionDecoration[] = [];
    try {
      result = projectGts(document.getText(), document.fileName, {
        typeCheckingOnly: false,
      }).decorations;
    } catch {
      // Syntax errors while typing are reported through the mapper.
    }
    cache.set(document, { version: document.version, decorations: result });
    return result;
  }
  const attributes = api.window.createTextEditorDecorationType({
    fontStyle: "italic",
  });
  const literals = api.window.createTextEditorDecorationType({
    color: new api.ThemeColor("symbolIcon.stringForeground"),
  });
  const range = (doc: vscode.TextDocument, item: ProjectionDecoration) =>
    new api.Range(doc.positionAt(item.start), doc.positionAt(item.end));
  function update() {
    for (const editor of api.window.visibleTextEditors) {
      const doc = editor.document;
      if (doc.languageId !== "gaming-ts") continue;
      const data = decorations(doc);
      editor.setDecorations(
        attributes,
        data.filter((d) => d.kind === "gtsAttribute").map((d) => range(doc, d)),
      );
      editor.setDecorations(
        literals,
        data
          .filter((d) => d.kind === "literalFromId")
          .map((d) => range(doc, d)),
      );
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let trigger: ReturnType<typeof setTimeout> | undefined;
  update();
  return [
    attributes,
    literals,
    { dispose: () => clearTimeout(timer) },
    { dispose: () => clearTimeout(trigger) },
    api.window.onDidChangeVisibleTextEditors(update),
    api.languages.registerCodeLensProvider("gaming-ts", {
      provideCodeLenses(doc) {
        return decorations(doc)
          .filter((d) => d.kind === "directActionStub")
          .map(
            (d) =>
              new api.CodeLens(range(doc, d), {
                title: "~action",
                command: "",
              }),
          );
      },
    }),
    api.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      if (document.languageId !== "gaming-ts") return;
      clearTimeout(timer);
      timer = setTimeout(update, 120);
      if (
        document !== api.window.activeTextEditor?.document ||
        contentChanges.length !== 1
      )
        return;
      const change = contentChanges[0];
      if (change.rangeLength || (change.text !== ":" && change.text !== " "))
        return;
      const prefix = document
        .lineAt(change.range.start.line)
        .text.slice(0, change.range.start.character);
      const shortcut = change.text === ":";
      if (shortcut ? /[\w"']$/.test(prefix) : !/^\s*[\w$]+$/.test(prefix))
        return;
      // Monaco fires the change before moving the caret and sending didChange.
      const version = document.version;
      const caret = change.range.start.translate(0, 1);
      clearTimeout(trigger);
      trigger = setTimeout(() => {
        const editor = api.window.activeTextEditor;
        if (
          document.version !== version ||
          document !== editor?.document ||
          !editor.selection.active.isEqual(caret)
        )
          return;
        void api.commands.executeCommand(
          shortcut
            ? "editor.action.triggerSuggest"
            : "editor.action.triggerParameterHints",
        );
      }, 0);
    }),
  ];
}
