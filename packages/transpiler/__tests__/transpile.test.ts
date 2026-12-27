/// <reference types="node" />

import { readFile } from "node:fs/promises";
import { SourceMap } from "node:module";
import path from "node:path";
import { getLineInfo, parse } from "acorn";
import { test, expect } from "vitest";
import { transpile } from "../src/index.ts";

test("basic transpile pipeline", async () => {
  const source = await readFile(
    path.resolve(import.meta.dirname, "../../../examples/local/test.gts"),
    "utf8",
  );
  const { code, sourceMap } = transpile(source, "test.gts", {});
  expect(code).toMatchSnapshot();
  require("node:fs").writeFileSync(
    path.resolve(import.meta.dirname, "../../../temp/out.js"),
    `${code}\n//# sourceMappingURL=${sourceMap.toUrl()}`,
  );
  parse(code, { ecmaVersion: "latest", sourceType: "module" });

  const inline = sourceMap.toUrl().split(",")[1];
  const payload = JSON.parse(Buffer.from(inline, "base64").toString("utf8"));
  expect(payload).toMatchObject({
    version: 3,
    sources: ["test.gts"],
    sourcesContent: [source],
    mappings: sourceMap.mappings,
  });
});

test("source map traces hoisted definitions and shortcut calls", () => {
  const source = [
    "define first;",
    'const label: string = "🎲"; const amount: number = 42;',
    "define skill {",
    "  id 123 as Demo;",
    '  :damage("水🎲", amount);',
    "  throw new Error(label);",
    "};",
  ].join("\r\n");
  const { code, sourceMap } = transpile(source, "test.gts", {});
  parse(code, { ecmaVersion: "latest", sourceType: "module" });
  const map = new SourceMap(JSON.parse(sourceMap.toString()));

  function check(generated: string, original: string) {
    expect(code).toContain(generated);
    expect(source).toContain(original);
    const from = getLineInfo(code, code.indexOf(generated));
    const to = getLineInfo(source, source.indexOf(original));
    expect(map.findEntry(from.line - 1, from.column)).toMatchObject({
      originalSource: "test.gts",
      originalLine: to.line - 1,
      originalColumn: to.column,
    });
  }
  check('"skill"', "skill");
  check("Demo", "Demo");
  check("__gts_fnArg.damage", ":damage");
  check("damage", "damage");
  check("amount)", "amount)");
  check("throw", "throw");
  check("amount =", "amount:");
  check("__gts_createDefine(", "define first");
});

test("erases TS syntax without restoring gaps between moved statements or fields", () => {
  const source = `
    import type Types = require("types");
    define first;
    const once: number = 1;
    define second;
    abstract class Base extends Parent<number> {
      declare x: number;
      abstract y: string;
      method(x: number): void;
      method(x: number) {}
      static { this.value = once; }
    }
    export default function read(s?: string): number {
      return s?.trim?.().length ?? 0;
    }
  `;
  const { code } = transpile(source, "test.gts", {});
  parse(code, { ecmaVersion: "latest", sourceType: "module" });
  expect(code.match(/const once/g)).toHaveLength(1);
  expect(code).toContain("s?.trim?.().length");
});

test("rejects TypeScript assignments that cannot be emitted as ES modules", () => {
  for (const source of ['import Foo = require("foo");', "export = Foo;"]) {
    expect(() => transpile(source, "test.gts", {})).toThrow(
      /TypeScript feature not supported/,
    );
  }
});

test("preserves array holes and parenthesizes comma expressions", () => {
  const source = `
    const [, x] = [, 1, ,];
    const get = (n = (x, 2)) => ({ value: (x, n) });
  `;
  const { code } = transpile(source, "test.gts", {});
  const ast = parse(code, { ecmaVersion: "latest", sourceType: "module" });
  expect(ast.body.at(-2)).toMatchObject({
    declarations: [
      {
        id: { elements: [null, { name: "x" }] },
        init: { elements: [null, { value: 1 }, null] },
      },
    ],
  });
});
