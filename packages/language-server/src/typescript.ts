import type { Connection } from "@volar/language-server";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { API, Project } from "typescript/async";
import type { SourceFile } from "typescript/ast";
import { URI } from "vscode-uri";
import type { TypeScriptQueries } from "./plugin.ts";

type Ast = typeof import("typescript/ast");
type Connect = (
  connection: Connection,
) => Promise<{ api: API<true>; ast: Ast } | undefined>;

export function createTypeScriptQueries(
  connection: Connection,
  connect: Connect,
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
      await using initSnapshot =
        await sdk.api.getCurrentLanguageServerSnapshot();
      let project = await initSnapshot.getDefaultProjectForFile(uri.fsPath);
      await using updatedSnapshot = project?.dirty
        ? await sdk.api.getCurrentLanguageServerSnapshot(
            { ensurePrograms: [project.id] },
            initSnapshot,
          )
        : undefined;

      if (project && updatedSnapshot) {
        project = updatedSnapshot.getProject(project.id);
      }
      const file = await project?.program.getSourceFile(uri.fsPath);
      if (!project || !file || file.originalText !== document.getText()) {
        return;
      }
      return await run(project, file, sdk.ast);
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
        for (const { position } of positions ?? []) {
          const propExpr = ts.getTokenAtPosition(file, position - 1)?.parent;
          if (!propExpr || !ts.isPropertyAccessExpression(propExpr)) {
            continue;
          }
          const result = await project.languageService.getCompletionsAtPosition(
            file.fileName,
            position,
          );
          if (!result) {
            continue;
          }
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
        }
      });
    },
    signatureHelp(document, position) {
      return query(document, async (project, file, ts) => {
        const positions = file.spanMap?.originalToVirtualPositions(
          document.offsetAt(position),
          ts.SpanMapFeature.SignatureHelp,
        );
        for (const { position } of positions ?? []) {
          const call = ts.getTokenAtPosition(file, position - 1).parent;
          if (!call || !ts.isCallExpression(call)) {
            continue;
          }
          const callee = call.expression;
          if (!ts.isPropertyAccessExpression(callee)) {
            continue;
          }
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
