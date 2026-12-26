import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { projectGts, toTypeScriptMappings } from "../src/index.ts";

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
      "const a =",
      "define x",
      "define support { cost 1,; :; };",
      "define support { :(); };",
      "define support { cost 1, ; };",
      "define support { cost 1; : }",
    ]) {
      const { text, segments } = projectGts(content, "test.gts", options);
      expect(text).toContain("__gts_root_vm");
      let end = 0;
      for (const s of segments) {
        expect(s.virtualStart).toBeGreaterThanOrEqual(end);
        expect(s.virtualEnd).toBeGreaterThanOrEqual(s.virtualStart);
        if (s.usage === "completion") {
          expect(s.virtualEnd).toBe(s.virtualStart);
          expect(content.slice(s.originalStart, s.originalEnd)).toMatch(
            /^\s*$/,
          );
        } else if (s.usage === "autoImport") {
          expect(s.kind).toBe("verbatim");
          expect(s.virtualEnd).toBe(s.virtualStart);
          expect(s.originalEnd).toBe(s.originalStart);
        } else if (s.virtualStart === s.virtualEnd) {
          expect(s.originalEnd).toBe(s.originalStart);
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
  expect(text).not.toContain("\n0;");
  const last = anchors[0];
  expect(last.originalStart).toBe(prefix.length);
  expect(text[last.virtualStart - 1]).toBe("\n");
  expect(last.kind).toBe("verbatim");
});

test.each([
  ["define support { cost 1; :", "\n  ", ":drawCards(1); };"],
  ["define support { :", " \t  ", "};"],
  ["define support { :", "", "; };"],
  ["define support { :", "", "};"],
  ["define support { :drawCards(:", "", "); };"],
  ["define support { :foo.", "  ", "; };"],
  ["define x :(:", "\r\n ", ");"],
])("maps the missing property in %s%j%s", (prefix, space, suffix) => {
  const content = prefix + space + suffix;
  const { text, segments } = projectGts(content, "a.gts", {
    typeCheckingOnly: false,
  });
  const cursor = segments.find((s) => s.usage === "completion")!;
  expect(cursor).toMatchObject({
    virtualEnd: cursor.virtualStart,
    originalStart: prefix.length,
    originalEnd: prefix.length + space.length,
  });
  expect(text[cursor.virtualStart - 1]).toBe(".");
  if (!space) {
    expect(segments).not.toContainEqual(
      expect.objectContaining({
        virtualStart: cursor.virtualStart,
        virtualEnd: cursor.virtualStart + 1,
        originalStart: prefix.length,
        originalEnd: prefix.length + 1,
      }),
    );
  }
});

test.each(["", " ", " \t "])(
  "maps a missing final argument before %j",
  (gap) => {
    const prefix = "define support { cost 1,";
    const { text, segments } = projectGts(prefix + gap + "; };", "a.gts", {
      typeCheckingOnly: false,
    });
    const comma = text.indexOf(", ,)") + 2;
    expect(segments.filter((s) => s.usage === "completion")).toMatchObject([
      {
        virtualStart: comma - 1,
        virtualEnd: comma - 1,
        originalStart: prefix.length,
        originalEnd: prefix.length + gap.length,
      },
    ]);
    expect(segments).toContainEqual(
      expect.objectContaining({
        virtualStart: comma,
        virtualEnd: comma + 1,
        originalStart: prefix.length,
        originalEnd: prefix.length + (gap.length || 1),
      }),
    );
  },
);

test("keeps the empty attribute hint between adjacent braces", () => {
  const content = "define character {};";
  const { text, segments } = projectGts(content, "a.gts", {
    typeCheckingOnly: false,
  });
  const dot = text.indexOf(".// @ts-ignore") + 1;
  const cursor = content.indexOf("}");
  expect(segments).toContainEqual({
    virtualStart: dot,
    virtualEnd: dot,
    originalStart: cursor,
    originalEnd: cursor,
    kind: "verbatim",
    usage: "source",
  });
});

test("keeps both diagnostic endpoints of nested rewritten expressions", () => {
  const content = "define x :(:name);";
  const { text, segments } = projectGts(content, "a.gts", {
    typeCheckingOnly: true,
  });
  const start = text.indexOf("(__gts_fnArg) =>");
  const member = text.indexOf("__gts_fnArg.name");
  const end = member + "__gts_fnArg.name".length;
  const points = segments
    .filter((s) => s.usage === "diagnostic" && s.virtualStart === s.virtualEnd)
    .map((s) => [s.virtualStart, s.originalStart]);
  expect(points).toEqual(
    expect.arrayContaining([
      [start, content.indexOf("(")],
      [member, content.indexOf(":name")],
      [end, content.indexOf(")")],
      [end, content.indexOf(")") + 1],
    ]),
  );
});

test.each([";", " ;const b = 1;const c = 2;"])(
  "prefers the entire copied suffix %j over a recovery fallback",
  (rest) => {
    const prefix = "const a =";
    const { text, segments } = projectGts(prefix + rest, "a.gts", {
      typeCheckingOnly: false,
    });
    const start = text.indexOf(prefix) + prefix.length;
    expect(
      segments.filter((s) => s.virtualStart >= start && s.usage === "source"),
    ).toEqual([
      {
        virtualStart: start,
        virtualEnd: start + rest.length,
        originalStart: prefix.length,
        originalEnd: prefix.length + rest.length,
        kind: "verbatim",
        usage: "source",
      },
    ]);
  },
);

test("maps the character after a recovered statement in a direct action", () => {
  const prefix = "define x { const a =";
  const { text, segments } = projectGts(prefix + " }", "a.gts", {
    typeCheckingOnly: false,
  });
  const end = text.indexOf("}", text.indexOf("const a ="));
  expect(segments.filter((s) => s.virtualStart === end)).toEqual([
    {
      virtualStart: end,
      virtualEnd: end,
      originalStart: prefix.length,
      originalEnd: prefix.length,
      kind: "atom",
      usage: "diagnostic",
    },
    {
      virtualStart: end,
      virtualEnd: end + 1,
      originalStart: prefix.length,
      originalEnd: prefix.length + 1,
      kind: "atom",
      usage: "diagnostic",
    },
  ]);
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
  const bindingEnd = source.indexOf("Barbara") + "Barbara".length;
  const annotation = segments.find((s) =>
    text.startsWith(": __gts_binding_type_0", s.virtualStart),
  );
  expect(annotation).toMatchObject({
    originalStart: bindingEnd,
    originalEnd: bindingEnd,
    usage: "diagnostic",
  });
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

test("distinguishes an attribute's generated '(' from a call's original '('", () => {
  const content = "define support { cost(1); :drawCards(1); };";
  const { text, segments } = projectGts(content, "a.gts", {
    typeCheckingOnly: false,
  });
  const parens = segments
    .filter(
      (s) =>
        s.virtualStart < s.virtualEnd &&
        content[s.originalStart] === "(" &&
        text[s.virtualStart] === "(",
    )
    .map((s) => [s.originalStart, s.usage]);
  expect(parens).toEqual([
    [content.indexOf("("), "signature"],
    [content.lastIndexOf("("), "source"],
  ]);
});

test("decorations preserve the mapping of the underlying token", () => {
  const content = "define support { tags hydro; :drawCards(1); };";
  const { text, segments, decorations } = projectGts(content, "a.gts", {
    typeCheckingOnly: false,
  });
  expect(
    decorations.map(({ kind, start, end }) => [
      kind,
      content.slice(start, end),
    ]),
  ).toEqual([
    ["gtsAttribute", "support"],
    ["gtsAttribute", "tags"],
    ["literalFromId", "hydro"],
    ["directActionStub", ":"],
  ]);
  for (const { start, end, kind } of decorations) {
    const stub = kind === "directActionStub";
    const generated = stub ? "0" : content.slice(start, end);
    const segment = segments.find(
      (s) =>
        s.originalStart === start &&
        s.originalEnd === end &&
        text.slice(s.virtualStart, s.virtualEnd) === generated,
    );
    expect(segment).toMatchObject(
      stub
        ? { usage: "diagnostic", kind: "atom" }
        : { usage: "source", kind: "verbatim" },
    );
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
