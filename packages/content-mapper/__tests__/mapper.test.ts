import { test, expect } from "vitest";
import { SpanMap, SpanMapFeature } from "typescript/ast";
import { projectGts } from "@gi-tcg/gts-transpiler";
import { createConnection } from "../src/connection.ts";
import { openNodeProject } from "../src/node-project.ts";
import { toTypeScriptMappings } from "../src/typescript.ts";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  symlinkSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const params = {
  configFileName: "/workspace/tsconfig.json",
  compilerOptions: {},
  projectHandle: "a",
};

test("isolates options, uses unsaved text and releases closed projects", async () => {
  const mapper = createConnection();
  expect(await mapper.initialize({ positionEncodings: ["utf-16"] })).toEqual({
    positionEncoding: "utf-16",
    diagnosticSource: "gts",
  });
  for (const projectHandle of ["a", "b"]) {
    await mapper.openProject({
      ...params,
      projectHandle,
      options: { providerImportSource: "/" + projectHandle },
    });
  }
  const input = {
    projectHandle: "a",
    fileName: "/workspace/one.gts",
    content: "export const n = 42;",
  };
  const { text } = await mapper.transform(input);
  expect(text).toContain('from "/a/vm"');
  expect(text).toContain(input.content);
  await mapper.closeProject({ projectHandle: "a" });
  expect(() => mapper.transform(input)).toThrow(/handle/);
  expect(
    (await mapper.transform({ ...input, projectHandle: "b" })).text,
  ).toContain('from "/b/vm"');
  const invalid = await mapper.openProject({
    ...params,
    options: { runtimeImportSource: 1 },
  });
  expect(invalid.optionDiagnostics?.[0].path).toEqual(["runtimeImportSource"]);
  mapper.dispose?.();
  expect(() => mapper.transform(input)).toThrow(/handle/);
});

test("reports parser failures at original UTF-16 offsets", async () => {
  const mapper = createConnection();
  await mapper.openProject(params);
  const content = "// 🎮\r\ndefine character { health";
  const result = await mapper.transform({
    projectHandle: "a",
    fileName: "a.gts",
    content,
  });
  expect(result.diagnostics).toMatchObject([
    { start: content.length, length: 0, code: 1 },
  ]);
});

test("TS sees exact cursors and full token ranges next to generated code", async () => {
  const mapper = createConnection();
  await mapper.openProject(params);
  const content = [
    "define character { id 1201 as Barbara; health 1,   ; };",
    "define skill { :; };",
    "const x =;",
  ].join("\r\n");
  const { text, mappings } = await mapper.transform({
    projectHandle: "a",
    fileName: "a.gts",
    content,
  });
  const map = new SpanMap(
    mappings!.map(([virtualStart, v, originalStart, o, kind, features]) => ({
      virtualStart,
      virtualEnd: virtualStart + v,
      originalStart,
      originalEnd: originalStart + o,
      kind,
      features,
    })),
  );
  const comma = text.indexOf(", ,)") + 2;
  const gap = content.indexOf(", ") + 1;
  expect(
    map.virtualToOriginalSpan({ pos: comma, end: comma + 1 }).range,
  ).toEqual({
    pos: gap,
    end: gap + 3,
  });
  for (let i = 0; i <= 3; i++) {
    const positions = map.originalToVirtualPositions(
      gap + i,
      SpanMapFeature.Completion,
    );
    expect(
      positions.some(
        ({ position, fidelity }) =>
          position === comma - 1 && SpanMap.isExact(fidelity),
      ),
    ).toBe(true);
  }
  const member = content.indexOf(":;") + 1;
  const cursor = text.indexOf("__gts_fnArg.;") + "__gts_fnArg.".length;
  const [completion] = map.originalToVirtualPositions(
    member,
    SpanMapFeature.Completion,
  );
  expect(completion.position).toBe(cursor);
  expect(SpanMap.isExact(completion.fidelity)).toBe(true);
  expect(
    map.virtualToOriginalSpan({ pos: cursor, end: cursor + 1 }).range,
  ).toEqual({ pos: member, end: member });
  for (const [prefix, original, token] of [
    ["const ", "as ", "Barbara"],
    ["const x =", "const x =", ";"],
  ]) {
    const pos = text.indexOf(prefix + token) + prefix.length;
    const expected = content.indexOf(original + token) + original.length;
    const mapped = map.virtualToOriginalSpan({ pos, end: pos + token.length });
    expect(SpanMap.isExact(mapped.fidelity)).toBe(true);
    expect(mapped.range).toEqual({
      pos: expected,
      end: expected + token.length,
    });
  }
});

test.each([
  ["define support { :", "; };"],
  ["define support { cost 1,", ",2; };"],
])("expands whitespace into completion points after %s", (prefix, suffix) => {
  const projection = projectGts(prefix + " \t " + suffix, "a.gts", {
    typeCheckingOnly: false,
  });
  const cursors = projection.segments.filter((s) => s.usage === "completion");
  expect(cursors).toHaveLength(1);
  const { virtualStart } = cursors[0];
  const points = toTypeScriptMappings(projection).filter(
    ([start, , , , , features]) => start === virtualStart && features === 4,
  );
  expect(points).toEqual(
    [0, 1, 2, 3].map((i) => [virtualStart, 0, prefix.length + i, 0, 0, 4]),
  );
});

test("fingerprints nearest gamingTs config and honors explicit overrides", ({
  onTestFinished,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "gts-config-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const project = { ...params, configFileName: join(dir, "tsconfig.json") };
  const nested = join(dir, "nested");
  mkdirSync(nested);
  const fileName = join(nested, "card.gts");
  const pkg = join(nested, "package.json");
  writeFileSync(
    join(dir, "package.json"),
    '{"gamingTs":{"providerImportSource":"root"}}',
  );
  writeFileSync(fileName, "");
  const before = openNodeProject(project, {});
  expect(before.watchedFiles).toContain(pkg);
  expect(before.configFor(fileName).providerImportSource).toBe("root");
  writeFileSync(pkg, '{"gamingTs":{"providerImportSource":"nested"}}');
  const initial = openNodeProject(project, {});
  expect(before.configIdentity).not.toBe(initial.configIdentity);
  expect(before.configFor(fileName).providerImportSource).toBe("root");
  expect(initial.configFor(fileName).providerImportSource).toBe("nested");
  expect(initial.watchedFiles).toContain(pkg);
  expect(
    openNodeProject(project, { providerImportSource: "explicit" }).configFor(
      fileName,
    ).providerImportSource,
  ).toBe("explicit");
  writeFileSync(pkg, "{}");
  const refreshed = openNodeProject(project, {});
  expect(initial.configIdentity).not.toBe(refreshed.configIdentity);
  expect(refreshed.configFor(fileName).providerImportSource).toBe("root");
});

test("TS 7.1 CLI checks GTS, required attributes and TS imports", ({
  onTestFinished,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "gts-ts7-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const pkg = join(import.meta.dirname, "..");
  const modules = join(dir, "node_modules", "@gi-tcg");
  mkdirSync(modules, { recursive: true });
  symlinkSync(pkg, join(modules, "gts-content-mapper"), "junction");
  for (const name of ["vm.d.ts", "runtime.d.ts"]) {
    copyFileSync(
      join(pkg, "../../examples/provider/dist", name),
      join(dir, name),
    );
  }
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        module: "preserve",
        target: "esnext",
        types: [],
        skipLibCheck: true,
      },
      contentMappers: [
        {
          package: "@gi-tcg/gts-content-mapper",
          options: {
            providerImportSource: ".",
            runtimeImportSource: "./runtime",
          },
        },
      ],
      include: ["*.gts", "*.ts"],
    }),
  );
  const tsc = join(
    createRequire(import.meta.url).resolve("typescript/package.json"),
    "../bin/tsc",
  );
  function run(...args: string[]) {
    const { stdout, stderr, status } = spawnSync(
      process.execPath,
      [tsc, "--pretty", "false", ...args],
      { cwd: dir, encoding: "utf8" },
    );
    return { status, output: stdout + stderr };
  }
  const card = join(dir, "a.gts");
  const consumer = join(dir, "b.ts");
  const content =
    'define character {\r\n  id 1201 as Barbara;\r\n  health "bad";\r\n};\r\nexport const n = 42;';
  writeFileSync(card, content);
  writeFileSync(
    consumer,
    'import { Barbara, n } from "./a.gts";\nexport const value: string = n;\nexport { Barbara };',
  );
  expect(run().output).toContain("TS18068");
  const bad = run("--runExternalCode");
  expect(bad.status).not.toBe(0);
  expect(bad.output).toContain("a.gts(3,10): error TS2345");
  expect(bad.output).toContain("a.gts(1,18): error TS2345");
  expect(bad.output).toContain("b.ts(2,14): error TS2322");
  const comment = "// " + "x".repeat(4 * 1024 * 1024) + "\r\n";
  writeFileSync(card, comment + content);
  expect(run("--runExternalCode").output).toContain(
    "a.gts(4,10): error TS2345",
  );
  writeFileSync(card, content.replace('"bad";', "10; energy 3;"));
  writeFileSync(
    consumer,
    'import { n } from "./a.gts"; export const value: number = n;',
  );
  expect(run("--runExternalCode")).toEqual({ status: 0, output: "" });
  expect(
    run(
      "--runExternalCode",
      "--noEmit",
      "false",
      "--declaration",
      "--emitDeclarationOnly",
      "--declarationMap",
    ),
  ).toEqual({ status: 0, output: "" });
  expect(readFileSync(join(dir, "a.d.gts.ts"), "utf8")).toContain(
    "CharacterHandle<never>",
  );
  const map = JSON.parse(readFileSync(join(dir, "a.d.gts.ts.map"), "utf8"));
  expect(map.sources).toEqual(["a.gts"]);
});
