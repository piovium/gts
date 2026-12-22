import type * as vscode from "vscode";

interface Tokens {
  data: number[];
  tokenTypes: string[];
  tokenModifiers: string[];
}

// Native Preview already owns VS Code's semantic token provider. Render the
// extra styles from the GTS server without replacing the native classifications.
export function registerTs7Features(
  api: typeof vscode,
  requestTokens: (uri: string) => Promise<Tokens>,
): vscode.Disposable[] {
  const attributes = api.window.createTextEditorDecorationType({
    fontStyle: "italic",
  });
  const literals = api.window.createTextEditorDecorationType({
    color: new api.ThemeColor("symbolIcon.stringForeground"),
  });
  let disposed = false;
  async function render(editor: vscode.TextEditor) {
    const doc = editor.document;
    const version = doc.version;
    const { data, tokenTypes, tokenModifiers } = await requestTokens(
      doc.uri.toString(),
    );
    if (
      disposed ||
      doc.isClosed ||
      version !== doc.version ||
      !api.window.visibleTextEditors.includes(editor)
    )
      return;
    const italic: vscode.Range[] = [];
    const strings: vscode.Range[] = [];
    let line = 0;
    let column = 0;
    const modifier = tokenModifiers.indexOf("gtsAttribute");
    for (let i = 0; i < data.length; i += 5) {
      line += data[i];
      column = (data[i] ? 0 : column) + data[i + 1];
      const range = new api.Range(line, column, line, column + data[i + 2]);
      if (modifier >= 0 && data[i + 4] & (1 << modifier)) italic.push(range);
      else if (tokenTypes[data[i + 3]] === "string") strings.push(range);
    }
    editor.setDecorations(attributes, italic);
    editor.setDecorations(literals, strings);
  }
  function update() {
    for (const editor of api.window.visibleTextEditors) {
      if (editor.document.languageId === "gaming-ts")
        void render(editor).catch((error) => {
          if (!disposed) console.error(error);
        });
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let trigger: ReturnType<typeof setTimeout> | undefined;
  update();
  return [
    attributes,
    literals,
    {
      dispose: () => {
        disposed = true;
        clearTimeout(timer);
      },
    },
    { dispose: () => clearTimeout(trigger) },
    api.window.onDidChangeVisibleTextEditors(update),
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
      // VS Code fires the change before moving the caret and sending didChange.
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
