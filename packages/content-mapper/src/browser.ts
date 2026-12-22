import type { ContentMapper } from "@gytx-ai-slops/ts-browser-content-mapper";
import manifest from "../package.json" with { type: "json" };
import { createConnection } from "./connection.ts";

// A browser workspace supplies both module names through tsconfig options.
// No file system traversal or dynamic configuration is needed here.
const mapper: ContentMapper = {
  name: manifest.name,
  version: manifest.version,
  extensions: [".gts"],
  create: () => createConnection(),
};
export default mapper;
