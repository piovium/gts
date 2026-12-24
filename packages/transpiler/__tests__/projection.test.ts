import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { projectGts } from "../src/index.ts";

const example = readFileSync(
  new URL("../../../examples/local/test.gts", import.meta.url),
  "utf8",
);
const source = [
  "// 中文 🎮",
  "define character {",
  "  id 1201 as Barbara;",
  '  health "bad";',
  "  energy 3;",
  "};",
].join("\r\n");

test.each([true, false])(
  "preserves generated types and emits valid disjoint spans (checking=%s)",
  (typeCheckingOnly) => {
    const options = { typeCheckingOnly };
    for (const content of [
      example,
      source,
      "",
      "// comment",
      "#!/usr/bin/env node\n",
      "const a = ;",
      "define support { cost 1, ; };",
      "define support { cost 1; : }",
    ]) {
      const { text, segments } = projectGts(content, "test.gts", options);
      expect(text).toContain("__gts_root_vm");
      let end = 0;
      for (const s of segments) {
        expect(s.virtualStart).toBeGreaterThanOrEqual(end);
        if (s.usage === "completion" || s.usage === "autoImport") {
          expect(s.kind).toBe("verbatim");
          expect(s.virtualEnd).toBe(s.virtualStart);
          expect(s.originalEnd).toBe(s.originalStart);
        } else {
          expect(s.virtualEnd).toBeGreaterThan(s.virtualStart);
        }
        expect(s.virtualEnd).toBeLessThanOrEqual(text.length);
        expect(s.originalStart).toBeGreaterThanOrEqual(0);
        expect(s.originalEnd).toBeGreaterThanOrEqual(s.originalStart);
        expect(s.originalEnd).toBeLessThanOrEqual(content.length);
        if (s.kind === "verbatim") {
          expect(text.slice(s.virtualStart, s.virtualEnd)).toBe(
            content.slice(s.originalStart, s.originalEnd),
          );
        }
        end = s.virtualEnd;
      }
    }
  },
);

test.each([
  ["", "DamageType;"],
  ["#!/usr/bin/env node\n", "DamageType;"],
  ["// 🎮\r\n// License\r\n", "\r\n/** Docs */\r\nconst x = DamageType;"],
  ["", "/** Docs */\nconst x = DamageType;"],
  ['import { A } from "./a.gts" // keep\r\n', "DamageType;"],
  ['import "./a.gts"; /* keep\nme */\n', "\nDamageType;"],
  ['import "./a";\nimport "./z"; // keep\n', "DamageType;"],
  ["", 'import "./a.gts"; DamageType;'],
])("maps new imports after %j and before %j", (prefix, rest) => {
  const { text, segments } = projectGts(prefix + rest, "a.gts", {
    typeCheckingOnly: false,
  });
  const anchors = segments.filter((s) => s.usage === "autoImport");
  expect(anchors).toHaveLength(1);
  const last = anchors[0];
  expect(last.originalStart).toBe(prefix.length);
  expect(text[last.virtualStart - 1]).toBe("\n");
  expect(last.kind).toBe("verbatim");
});

test("a bare shortcut requests completion just after the member dot", () => {
  const content = "define support { cost 1; :\n  :drawCards(1); };";
  const { text, segments } = projectGts(content, "a.gts", {
    typeCheckingOnly: false,
  });
  const cursor = segments.find((s) => s.usage === "completion")!;
  expect(cursor.originalStart).toBe(content.indexOf(":") + 1);
  expect(text.slice(0, cursor.virtualStart)).toMatch(/__gts_fnArg\.$/);
  expect(cursor.kind).toBe("verbatim");
});

test("keeps binding names, signature help and arguments independent", () => {
  const { text, segments, decorations } = projectGts(source, "a.gts", {
    typeCheckingOnly: false,
  });
  const spans = segments.map((s) => [
    text.slice(s.virtualStart, s.virtualEnd),
    source.slice(s.originalStart, s.originalEnd),
    s.kind,
    s.usage,
  ]);
  expect(spans).toContainEqual(["Barbara", "Barbara", "verbatim", "source"]);
  expect(spans).toContainEqual(["health", "health", "verbatim", "source"]);
  expect(spans).toContainEqual(["(", " ", "atom", "signature"]);
  expect(spans).toContainEqual(['"bad"', '"bad"', "verbatim", "source"]);
  expect(spans).toContainEqual([
    expect.stringContaining(".RequiredMessage<"),
    expect.stringMatching(/^\{\r\n/),
    "atom",
    "diagnostic",
  ]);
  expect(
    decorations.map(({ start, end }) => source.slice(start, end)),
  ).toContain("health");
});

test("repeated receivers and implicit actions have local diagnostic spans", () => {
  const content =
    'const x = "__gts_attr_obj_3.";\ndefine support { cost 1; cost 2; :drawCards(1); };';
  const { text, segments } = projectGts(content, "a.gts", {
    typeCheckingOnly: false,
  });
  const receivers = segments.filter(
    (s) =>
      s.usage === "diagnostic" &&
      text.startsWith("__gts_attr_obj_", s.virtualStart),
  );
  expect(
    receivers.map((s) => content.slice(s.originalStart, s.originalEnd)),
  ).toEqual(["support", "cost", "cost", ":drawCards(1);"]);
  expect(receivers[0].virtualStart).toBeGreaterThan(
    text.indexOf("__gts_attr_obj_3."),
  );
  expect(receivers[1].originalStart).toBeLessThan(receivers[2].originalStart);
});
