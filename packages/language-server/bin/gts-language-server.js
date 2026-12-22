#!/usr/bin/env node
if (process.argv.includes("--version")) {
  const { default: pkg } = await import("../package.json", {
    with: { type: "json" },
  });
  console.log(pkg.version);
} else if (process.argv.includes("--ts7")) {
  await import("../dist/ts7-node.js");
} else if (process.argv.includes("--gts-only")) {
  await import("../dist/dsl.js");
} else {
  await import("../dist/node.js");
}
