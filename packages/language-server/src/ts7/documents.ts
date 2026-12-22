import {
  createLanguage,
  createLanguageService,
  createUriMap,
  type LanguageService,
  type DidChangeTextDocumentParams,
  type TextDocumentItem,
} from "@volar/language-service-v3";
import { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";
import { createGtsService } from "./plugin.ts";

// Only mirror open GTS buffers. No second TypeScript project or virtual FS.
export class GtsDocuments {
  private readonly language = createLanguage<URI>(
    [],
    createUriMap(true),
    () => {},
  );
  private readonly documents = new Map<string, TextDocument>();
  readonly service: LanguageService = createLanguageService(
    this.language,
    [createGtsService(false)],
    { workspaceFolders: [] },
    {},
  );

  private sync(document: TextDocument) {
    const text = document.getText();
    this.language.scripts.set(
      URI.parse(document.uri),
      {
        getText: (start, end) => text.slice(start, end),
        getLength: () => text.length,
        getChangeRange: () => undefined,
      },
      "gaming-ts",
    );
  }

  open({ uri, languageId, version, text }: TextDocumentItem): void {
    if (languageId !== "gaming-ts" && !URI.parse(uri).path.endsWith(".gts"))
      return;
    const doc = TextDocument.create(uri, languageId, version, text);
    this.documents.set(uri, doc);
    this.sync(doc);
  }

  change({ textDocument, contentChanges }: DidChangeTextDocumentParams): void {
    const document = this.documents.get(textDocument.uri);
    if (!document) return;
    this.sync(
      TextDocument.update(document, contentChanges, textDocument.version),
    );
  }

  close(uri: string): void {
    if (this.documents.delete(uri))
      this.language.scripts.delete(URI.parse(uri));
  }

  get(uri: string): TextDocument | undefined {
    return this.documents.get(uri);
  }

  dispose(): void {
    this.documents.clear();
    this.service.dispose();
  }
}
