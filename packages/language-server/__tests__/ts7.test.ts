import { test, expect } from "vitest";
import type { Message } from "vscode-jsonrpc";
import { createTs7Bridge } from "../src/ts7.ts";
import { extendLegend, mergeTokens } from "../src/ts7/tokens.ts";

test("preserves native indices, merges modifiers, and skips partially overlapping tokens", () => {
  expect(
    extendLegend({
      tokenTypes: ["variable", "method"],
      tokenModifiers: ["readonly"],
    }),
  ).toEqual({
    tokenTypes: ["variable", "method", "string"],
    tokenModifiers: ["readonly", "gtsAttribute"],
  });
  const native = {
    resultId: "ts",
    data: [
      3,
      2,
      4,
      1,
      1, // tags
      1,
      5,
      3,
      0,
      0,
    ],
  };
  const gts = {
    data: [
      3,
      2,
      4,
      1,
      2,
      0,
      5,
      5,
      2,
      0, // hydro
      1,
      4,
      2,
      1,
      2,
      0,
      3,
      3,
      1,
      2,
    ],
  };
  expect(mergeTokens(native, gts)).toEqual({
    data: [3, 2, 4, 1, 3, 0, 5, 5, 2, 0, 1, 5, 3, 0, 0],
  });
});

test("routes both directions, keeps request snapshots, and leaves TS files alone", async () => {
  const client: Message[] = [];
  const server: Message[] = [];
  const bridge = createTs7Bridge(
    (m) => server.push(m),
    (m) => client.push(m),
  );
  const send = (method: string, params: object, id?: number) =>
    bridge.fromClient({ jsonrpc: "2.0", method, params, id } as Message);
  const reply = (id: number, result: unknown) =>
    bridge.fromServer({ jsonrpc: "2.0", id, result });
  const uri = "file:///card.gts";
  const textDocument = { uri };
  const ts = { textDocument: { uri: "file:///card.ts" } };
  send(
    "initialize",
    { capabilities: {}, initializationOptions: { runExternalCode: false } },
    0,
  );
  expect(server[0]).toMatchObject({
    params: { initializationOptions: { runExternalCode: false } },
  });
  reply(0, {
    capabilities: {
      signatureHelpProvider: {},
      codeLensProvider: { resolveProvider: true },
      semanticTokensProvider: {
        legend: { tokenTypes: ["method"], tokenModifiers: [] },
        full: { delta: true },
        range: true,
      },
    },
  });
  await Promise.resolve();
  expect(client[0]).toMatchObject({
    result: { capabilities: { semanticTokensProvider: { full: true } } },
  });
  send("textDocument/didOpen", {
    textDocument: {
      uri,
      version: 1,
      languageId: "gaming-ts",
      text: "define support { cost 1; :drawCards(1); };",
    },
  });

  send("textDocument/codeLens", { textDocument }, 1);
  const reverse = {
    jsonrpc: "2.0",
    id: 1,
    method: "workspace/configuration",
    params: { items: [] },
  };
  bridge.fromServer(reverse);
  expect(client.at(-1)).toBe(reverse);
  const reverseResponse = { jsonrpc: "2.0", id: 1, result: [] };
  bridge.fromClient(reverseResponse);
  expect(server.at(-1)).toBe(reverseResponse);
  send("textDocument/didChange", {
    textDocument: { uri, version: 2 },
    contentChanges: [{ text: "" }],
  });
  send("textDocument/codeLens", { textDocument }, 2);
  reply(2, null);
  const lens = {
    range: { start: { line: 0, character: 1 }, end: { line: 0, character: 2 } },
    data: { resolve: 1 },
  };
  reply(1, [lens]);
  await expect
    .poll(() => client)
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 1,
          result: [
            lens,
            expect.objectContaining({
              command: { title: "~action", command: "" },
            }),
          ],
        }),
        expect.objectContaining({ id: 2, result: [] }),
      ]),
    );

  send(
    "textDocument/completion",
    { textDocument, context: { triggerKind: 2, triggerCharacter: ":" } },
    3,
  );
  expect(server.at(-1)).toMatchObject({
    params: { context: { triggerKind: 1 } },
  });
  const visible = { label: "damage", data: { resolve: 2 } };
  const list = {
    isIncomplete: true,
    items: [
      { label: "~action" },
      { label: "__gts_x" },
      { label: "ωAttrNameHint" },
      visible,
    ],
  };
  reply(3, list);
  await Promise.resolve();
  expect(client.at(-1)).toMatchObject({
    id: 3,
    result: { isIncomplete: true, items: [visible] },
  });
  send(
    "textDocument/signatureHelp",
    { ...ts, context: { triggerKind: 2, triggerCharacter: " " } },
    10,
  );
  expect(client.at(-1)).toMatchObject({ id: 10, result: null });
  send("textDocument/completion", ts, 4);
  reply(4, list);
  expect(client.at(-1)).toMatchObject({ id: 4, result: list });
  send("textDocument/codeLens", { textDocument }, 5);
  send("$/cancelRequest", { id: 5 });
  expect(server.at(-1)).toMatchObject({
    method: "$/cancelRequest",
    params: { id: 5 },
  });
  const canceled = {
    jsonrpc: "2.0",
    id: 5,
    error: { code: -32800, message: "cancelled" },
  };
  bridge.fromServer(canceled);
  expect(client.at(-1)).toBe(canceled);
  send("textDocument/didClose", { textDocument });
  send("textDocument/codeLens", { textDocument }, 6);
  reply(6, null);
  expect(client.at(-1)).toMatchObject({ id: 6, result: null });
  bridge.dispose();
});
