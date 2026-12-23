import { realpath } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import type { Connection } from "@volar/language-server/node.js";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { Project } from "typescript/async";
import type { SourceFile } from "typescript/ast";
import { URI } from "vscode-uri";
import type { TypeScriptQueries } from "./plugin.ts";

interface TypeScriptApiConnection {
  pipe: string;
  packageJsonPath: string;
}

type Ast = typeof import("typescript/ast");

async function connect(connection: Connection) {
  const info = await connection.sendRequest<TypeScriptApiConnection | null>(
    "gamingTs/typescriptApiConnection",
  );
  if (!info) return;
  // The wire format and AST belong to the running server's SDK.
  const manifest = await realpath(info.packageJsonPath);
  const require = createRequire(manifest);
  const { name } = require(manifest);
  const load = (subpath: "async" | "ast") =>
    import(pathToFileURL(require.resolve(`${name}/${subpath}`)).href);
  const { API }: typeof import("typescript/async") = await load("async");
  const ast: Ast = await load("ast");
  const api = await API.fromLSPConnection({ pipe: info.pipe });
  return { api, ast };
}

export function createTypeScriptQueries(
  connection: Connection,
): TypeScriptQueries {
  let session: ReturnType<typeof connect> | undefined;

  function getSession() {
    if (session) return session;
    const current = connect(connection).catch((error) => {
      connection.console.warn(
        `GamingTS: TypeScript API unavailable (${error})`,
      );
      return undefined;
    });
    session = current;
    current.then((sdk) => {
      if (!sdk && session === current) session = undefined;
    });
    return current;
  }

  async function query<T>(
    document: TextDocument,
    run: (project: Project, file: SourceFile, ast: Ast) => Promise<T>,
    retry = true,
  ): Promise<T | undefined> {
    const uri = URI.parse(document.uri);
    if (uri.scheme !== "file") return;
    const current = getSession();
    const sdk = await current;
    if (!sdk) return;
    try {
      // The TS client owns didOpen/didChange/didClose. Never replace its overlay.
      const snapshot = await sdk.api.getCurrentLanguageServerSnapshot();
      try {
        const project = await snapshot.getDefaultProjectForFile(uri.fsPath);
        const file = await project?.program.getSourceFile(uri.fsPath);
        if (!project || !file || file.originalText !== document.getText())
          return;
        return await run(project, file, sdk.ast);
      } finally {
        await snapshot.dispose();
      }
    } catch (error) {
      if (session === current) {
        session = undefined;
        await sdk.api.close().catch(() => {});
      }
      // A TS server restart invalidates the pipe. Retry once with a fresh one.
      if (retry) return query(document, run, false);
      connection.console.warn(
        `GamingTS: TypeScript API unavailable (${error})`,
      );
    }
  }

  return {
    async connect() {
      await getSession();
    },
    async dispose() {
      const current = session;
      session = undefined;
      const sdk = await current;
      await sdk?.api.close();
    },
    reportsDiagnostic(document, diagnostic) {
      return query(document, async (project, file) => {
        const errors = await project.program.getSyntacticDiagnostics(
          file.fileName,
        );
        return errors.some(
          (d) => d.source === diagnostic.source && d.code === diagnostic.code,
        );
      });
    },
    completions(document, position) {
      return query(document, async (project, file, ts) => {
        const positions = file.spanMap?.originalToVirtualPositions(
          document.offsetAt(position),
          ts.SpanMapFeature.Completion,
        );
        // At a bare ':' the adjacent statement may map to the same offset.
        const dot = positions?.find(
          ({ position }) => file.text[position - 1] === ".",
        );
        if (!dot) return;
        const result = await project.languageService.getCompletionsAtPosition(
          file.fileName,
          dot.position,
        );
        if (!result) return;
        return {
          isIncomplete: result.isIncomplete,
          items: result.entries.map(
            ({ name, kind, detail, sortText, insertText, filterText }) => ({
              label: name,
              kind,
              detail,
              sortText,
              insertText,
              filterText,
            }),
          ),
        };
      });
    },
    signatureHelp(document, position) {
      return query(document, async (project, file, ts) => {
        const positions = file.spanMap?.originalToVirtualPositions(
          document.offsetAt(position),
          ts.SpanMapFeature.SignatureHelp,
        );
        for (const { position } of positions ?? []) {
          if (file.text[position - 1] !== "(") continue;
          const call = ts.getTokenAtPosition(file, position - 1).parent;
          if (!call || !ts.isCallExpression(call)) continue;
          const callee = call.expression;
          if (!ts.isPropertyAccessExpression(callee)) continue;
          const signature = await project.checker.getResolvedSignature(call);
          const label =
            callee.name.getText() +
            (await project.checker.signatureToString(signature));
          const parameters = (await signature.getParameters()).map(
            ({ name }) => ({ label: name }),
          );
          return {
            signatures: [{ label, parameters }],
            activeSignature: 0,
            activeParameter: 0,
          };
        }
      });
    },
  };
}
