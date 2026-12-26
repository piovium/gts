import { test, expect, vi } from "vitest";
import { registerDecorations } from "../src/decoration.ts";

type Args = Parameters<typeof registerDecorations>;

class Position {
  constructor(readonly character: number) {}
  compareTo(other: Position) {
    return this.character - other.character;
  }
  isBeforeOrEqual(other: Position) {
    return this.compareTo(other) <= 0;
  }
}

class Range {
  constructor(
    readonly start: Position,
    readonly end: Position,
  ) {}
}

const range = (start: number, end: number) =>
  new Range(new Position(start), new Position(end));

function setup(options?: Args[2], text = "health 10;") {
  const document = {
    languageId: "gaming-ts",
    version: 1,
    getText: () => text,
    positionAt: (offset: number) => new Position(offset),
  };
  const left = { document, setDecorations: vi.fn() };
  const right = { document, setDecorations: vi.fn() };
  const other = {
    document: { languageId: "typescript" },
    setDecorations: vi.fn(),
  };
  const disposable = { dispose: vi.fn() };
  let change: () => void;
  const vscode = {
    Range,
    ThemeColor: class {
      constructor(readonly id: string) {}
    },
    Uri: { parse: (uri: string) => uri },
    window: {
      visibleTextEditors: [left, right, other],
      createTextEditorDecorationType: (style: object) => ({
        ...style,
        dispose: vi.fn(),
      }),
      onDidChangeVisibleTextEditors: () => disposable,
    },
    workspace: {
      onDidChangeTextDocument(listener: (event: object) => void) {
        change = () => {
          document.version++;
          listener({ document, contentChanges: [{}] });
        };
        return disposable;
      },
    },
  };
  const first = Promise.withResolvers<{
    attributes: Range[];
    unquotedStringLiterals: Range[];
  }>();
  const sendRequest = vi.fn().mockReturnValueOnce(first.promise);
  const client = {
    isRunning: () => true,
    sendRequest,
    code2ProtocolConverter: {
      asTextDocumentIdentifier: () => ({ uri: "file:///test.gts" }),
    },
    protocol2CodeConverter: { asRange: (range: unknown) => range },
  };
  const subscriptions = registerDecorations(
    vscode as unknown as Args[0],
    client as unknown as Args[1],
    options,
  );
  const dispose = () => subscriptions.forEach((s) => s.dispose());
  return {
    left,
    right,
    other,
    first,
    sendRequest,
    change: () => change(),
    dispose,
  };
}

test("coalesces edits and discards stale attribute ranges in split editors", async ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  onTestFinished(() => void vi.useRealTimers());
  const { left, right, other, first, sendRequest, change, dispose } = setup({
    elementIcons: false,
    unquotedStringLiterals: false,
  });
  expect(sendRequest).toHaveBeenCalledExactlyOnceWith(
    "gamingTs/attributeRanges",
    {
      textDocument: { uri: "file:///test.gts" },
    },
  );
  change();
  change();
  sendRequest.mockResolvedValueOnce({
    attributes: [],
    unquotedStringLiterals: [],
  });
  await vi.runAllTimersAsync();
  first.resolve({ attributes: [range(0, 6)], unquotedStringLiterals: [] });
  await first.promise;
  expect(sendRequest).toHaveBeenCalledTimes(2);
  for (const editor of [left, right]) {
    expect(editor.setDecorations).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ fontStyle: "italic" }),
      [],
    );
  }
  expect(other.setDecorations).not.toHaveBeenCalled();
  change();
  dispose();
  await vi.runAllTimersAsync();
  expect(sendRequest).toHaveBeenCalledTimes(2);
});

test("element icons work independently of attribute requests", () => {
  const { left, sendRequest, dispose } = setup({
    attributes: false,
    unquotedStringLiterals: false,
  });
  expect(sendRequest).not.toHaveBeenCalled();
  expect(left.setDecorations).toHaveBeenCalledWith(
    expect.objectContaining({ color: "#488ccb" }),
    [],
  );
  dispose();
});

test("icons override attribute names and both override unquoted strings", async () => {
  const { left, first, dispose } = setup(undefined, '"hydro" tags catalyst');
  first.resolve({
    attributes: [range(8, 12), range(0, 7)],
    unquotedStringLiterals: [range(13, 21), range(8, 12), range(1, 6)],
  });
  await first.promise;
  expect(left.setDecorations).toHaveBeenCalledWith(
    expect.objectContaining({ color: "#488ccb" }),
    [range(1, 6)],
  );
  expect(left.setDecorations).toHaveBeenCalledWith(
    expect.objectContaining({ fontStyle: "italic" }),
    [range(8, 12)],
  );
  expect(left.setDecorations).toHaveBeenCalledWith(
    expect.objectContaining({
      color: { id: "debugTokenExpression.string" },
    }),
    [range(13, 21)],
  );
  dispose();
});

test("disabled decorations leave their ranges available to strings", async () => {
  const { left, first, dispose } = setup(
    { attributes: false, elementIcons: false },
    "hydro",
  );
  first.resolve({
    attributes: [range(0, 5)],
    unquotedStringLiterals: [range(0, 5)],
  });
  await first.promise;
  expect(left.setDecorations).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      color: { id: "debugTokenExpression.string" },
    }),
    [range(0, 5)],
  );
  dispose();
});
