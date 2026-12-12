import { SourceMap } from "@volar/language-core";
import { expect, test } from "vitest";
import { transpileForVolar } from "../src/index.ts";

test.each([true, false])(
  "maps this-context errors on attribute receivers (typeCheckingOnly=%s)",
  (typeCheckingOnly) => {
    const source = "define support { cost 1; :drawCards(1); };";
    const { code, mappings } = transpileForVolar(source, "card.gts", {
      typeCheckingOnly,
    });
    const map = new SourceMap(mappings);
    for (const [callee, expected] of [
      [".cost(", "cost"],
      ['["~action"](', ":drawCards(1);"],
    ]) {
      const end = code.indexOf(callee);
      const start = code.lastIndexOf("__gts_attr_obj_", end);
      const ranges = map.toSourceRange(start, end, false, (data) =>
        Boolean(data.verification),
      );
      expect(Array.from(ranges, ([from, to]) => source.slice(from, to))).toContain(
        expected,
      );
    }
  },
);