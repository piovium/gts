#!/usr/bin/env node
if (process.argv.includes("--version")) {
  const { default: pkg } = await import("../package.json", {
    with: { type: "json" },
  });
  console.log(pkg.version);
} else {
  await import("../dist/node.js");
}
