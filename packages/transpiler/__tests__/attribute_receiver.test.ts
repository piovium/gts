import { expect, test } from "vitest";
import { projectGts } from "../src/index.ts";

test.each([true, false])(
  "maps this-context errors on attribute receivers (typeCheckingOnly=%s)",
  (typeCheckingOnly) => {
    const source = "define support { cost 1; :drawCards(1); };";
    const { text: code, segments } = projectGts(source, "card.gts", {
      typeCheckingOnly,
    });
    for (const [callee, expected] of [
      [".cost(", "cost"],
      ['["~action"](', ":drawCards(1);"],
    ]) {
      const end = code.indexOf(callee);
      const start = code.lastIndexOf("__gts_attr_obj_", end);
      const ranges = segments.filter(
        (s) =>
          s.usage === "diagnostic" &&
          s.virtualStart === start &&
          s.virtualEnd >= end,
      );
      expect(
        ranges.map((s) => source.slice(s.originalStart, s.originalEnd)),
      ).toContain(expected);
    }
  },
);
