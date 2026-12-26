import { funnel } from "remeda";
import type * as vscode from "vscode";
import type { BaseLanguageClient, Range } from "vscode-languageclient";
import * as SVG from "./svg.ts";

declare global {
  function btoa(str: string): string;
}

type ElementType = keyof typeof SVG;

const COLOR_MAP: Record<ElementType, string> = {
  cryo: "#63bacd",
  hydro: "#488ccb",
  pyro: "#d6684b",
  electro: "#917ce8",
  anemo: "#5ca8a6",
  geo: "#d29d5d",
  dendro: "#88b750",
};

const elements = Object.keys(SVG) as ElementType[];
const elementPattern = new RegExp(`\\b(${elements.join("|")})\\b`, "ig");

export interface DecorationOptions {
  attributes?: boolean;
  elementIcons?: boolean;
  unquotedStringLiterals?: boolean;
}

interface AttributeRanges {
  attributes: Range[];
  unquotedStringLiterals: Range[];
}

// Both lists are in source order. Adjacent ranges do not overlap.
function excludeOverlaps(ranges: vscode.Range[], higher: vscode.Range[]) {
  if (!higher.length) return ranges;
  let i = 0;
  return ranges.filter(({ start, end }) => {
    while (i < higher.length && higher[i].end.isBeforeOrEqual(start)) i++;
    return i === higher.length || end.isBeforeOrEqual(higher[i].start);
  });
}

export function registerDecorations(
  vscode: typeof import("vscode"),
  client?: BaseLanguageClient,
  {
    attributes = true,
    elementIcons = true,
    unquotedStringLiterals = true,
  }: DecorationOptions = {},
): vscode.Disposable[] {
  const attributeType =
    attributes && client
      ? vscode.window.createTextEditorDecorationType({ fontStyle: "italic" })
      : undefined;
  const stringType =
    unquotedStringLiterals && client
      ? vscode.window.createTextEditorDecorationType({
          color: new vscode.ThemeColor("debugTokenExpression.string"),
        })
      : undefined;
  const icons = new Map<ElementType, vscode.TextEditorDecorationType>();
  if (elementIcons) {
    for (const element of elements) {
      icons.set(
        element,
        vscode.window.createTextEditorDecorationType({
          color: COLOR_MAP[element],
          before: {
            contentIconPath: vscode.Uri.parse(
              `data:image/svg+xml;base64,${btoa(SVG[element])}`,
            ),
            width: "1.1em",
            height: "1.1em",
            textDecoration: "none; vertical-align: middle;",
          },
        }),
      );
    }
  }
  if (!attributeType && !stringType && !icons.size) return [];

  let disposed = false;
  function apply(
    document: vscode.TextDocument,
    type: vscode.TextEditorDecorationType,
    ranges: vscode.Range[],
  ) {
    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document === document) editor.setDecorations(type, ranges);
    }
  }

  async function update(document: vscode.TextDocument) {
    const iconRanges: vscode.Range[] = [];
    if (icons.size) {
      const ranges = new Map<ElementType, vscode.Range[]>();
      for (const match of document.getText().matchAll(elementPattern)) {
        const element = match[0].toLowerCase() as ElementType;
        if (!ranges.has(element)) ranges.set(element, []);
        const range = new vscode.Range(
          document.positionAt(match.index),
          document.positionAt(match.index + match[0].length),
        );
        ranges.get(element)!.push(range);
        iconRanges.push(range);
      }
      for (const [element, type] of icons) {
        apply(document, type, ranges.get(element) ?? []);
      }
    }

    if ((!attributeType && !stringType) || !client?.isRunning()) return;
    const { version } = document;
    try {
      const ranges = await client.sendRequest<AttributeRanges>(
        "gamingTs/attributeRanges",
        {
          textDocument:
            client.code2ProtocolConverter.asTextDocumentIdentifier(document),
        },
      );
      if (disposed || document.version !== version) return;
      const withoutIcons = (items: Range[]) =>
        excludeOverlaps(
          items
            .map((r) => client.protocol2CodeConverter.asRange(r))
            .sort((a, b) => a.start.compareTo(b.start)),
          iconRanges,
        );
      const names = attributeType ? withoutIcons(ranges.attributes) : [];
      if (attributeType) apply(document, attributeType, names);
      if (stringType) {
        const values = withoutIcons(ranges.unquotedStringLiterals);
        apply(document, stringType, excludeOverlaps(values, names));
      }
    } catch (error) {
      if (!disposed && client.isRunning())
        console.warn("GamingTS attribute ranges", error);
    }
  }

  // A document can be visible in several editor columns.
  function refresh(changed?: Set<vscode.TextDocument>) {
    const documents = new Set(
      vscode.window.visibleTextEditors.map((editor) => editor.document),
    );
    for (const document of documents) {
      if (
        document.languageId === "gaming-ts" &&
        (!changed || changed.has(document))
      ) {
        void update(document);
      }
    }
  }
  const pending = funnel(refresh, {
    minQuietPeriodMs: 100,
    reducer: (changed, document: vscode.TextDocument) =>
      (changed ?? new Set<vscode.TextDocument>()).add(document),
  });
  refresh();
  return [
    ...icons.values(),
    ...(attributeType ? [attributeType] : []),
    ...(stringType ? [stringType] : []),
    vscode.window.onDidChangeVisibleTextEditors(() => {
      pending.cancel();
      refresh();
    }),
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      if (contentChanges.length && document.languageId === "gaming-ts") {
        pending.call(document);
      }
    }),
    {
      dispose() {
        disposed = true;
        pending.cancel();
      },
    },
  ];
}
