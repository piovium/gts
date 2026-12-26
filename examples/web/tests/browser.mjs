import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  const page = await browser.newPage({
    viewport: { width: 1300, height: 800 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (entry) => {
    if (entry.type() === "error") errors.push(entry.text());
  });
  page.on("dialog", (dialog) =>
    /undo/i.test(dialog.message()) ? dialog.accept() : dialog.dismiss(),
  );
  await page.addInitScript(() => {
    window.changes = [];
    const ids = new WeakMap();
    let nextId = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message?.method === "textDocument/didChange") {
        const { uri, version } = message.params.textDocument;
        if (!ids.has(this)) ids.set(this, ++nextId);
        window.changes.push([ids.get(this), uri, version]);
      }
      return post.call(this, message, ...args);
    };
  });
  const url = server.resolvedUrls.local[0];
  await page.goto(url);
  await page.getByRole("status").filter({ hasText: "7.1 · WASM" }).waitFor();
  await page.evaluate(() => document.fonts.load("16px codicon"));
  await page.waitForLoadState("networkidle");
  assert(requests.some((path) => /tsc-.*\.wasm$/.test(path)));
  assert(
    requests.every((path) => !path.startsWith("http") || path.startsWith(url)),
  );
  await page.context().setOffline(true);

  const tab = (name) => page.getByRole("button", { name, exact: true });
  const word = (text) =>
    page.locator(".view-line span").getByText(text, { exact: true }).first();
  const active = (name) =>
    page.locator("#files [aria-current]", { hasText: name }).waitFor();
  const underline = page.locator(".squiggly-error").first();
  async function checkDecorations() {
    await page.waitForFunction(() => {
      const spans = [...document.querySelectorAll(".view-line span")];
      const health = spans.find((s) => s.textContent === "health");
      const hydro = spans.find((s) => s.textContent === "hydro");
      const catalyst = spans.find((s) => s.textContent === "catalyst");
      const icon = hydro?.previousElementSibling;
      return (
        health &&
        getComputedStyle(health).fontStyle === "italic" &&
        catalyst &&
        getComputedStyle(catalyst).color === "rgb(206, 145, 120)" &&
        icon &&
        getComputedStyle(icon, "::before").content.includes(
          "data:image/svg+xml",
        ) &&
        getComputedStyle(hydro).color === "rgb(72, 140, 203)"
      );
    });
  }
  async function checkHealthDiagnostic() {
    await word("10").dblclick();
    await page.keyboard.insertText("false");
    await underline.waitFor();
    await word("false").dblclick();
    await page.keyboard.insertText("10");
    await underline.waitFor({ state: "hidden" });
  }
  await checkDecorations();
  await tab("consumer.ts").click();
  await word("Barbara").click();
  await page.keyboard.press("F12");
  await active("example.gts");
  await page.keyboard.press("F2");
  await page.locator(".rename-box input:visible").fill("Example");
  await page.keyboard.press("Enter");
  await word("Example").waitFor();
  await tab("consumer.ts").click();
  await word("Example").waitFor();
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+z" : "Control+z",
  );
  await word("Barbara").waitFor();
  await tab("example.gts").click();
  await word("Barbara").waitFor();

  await word("health").dblclick();
  await page.keyboard.insertText("heal");
  await page.keyboard.press("Control+Space");
  await page
    .locator(".suggest-widget.visible .monaco-list-row", { hasText: "health" })
    .first()
    .dblclick();
  await word("health").waitFor();
  await checkDecorations();
  await underline.waitFor({ state: "hidden" });
  await checkHealthDiagnostic();
  await word("health").dblclick();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await page
    .locator(".parameter-hints-widget", { hasText: "health(value: number)" })
    .waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("PageDown");
  await page
    .locator(".view-line", { hasText: ':getVariable("foo")' })
    .first()
    .click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type(":");
  await page
    .locator(".suggest-widget.visible .monaco-list-row", { hasText: "damage" })
    .first()
    .waitFor();
  const changes = await page.evaluate(() => window.changes);
  assert(changes.length > 0);
  assert.equal(
    new Set(changes.map((change) => JSON.stringify(change))).size,
    changes.length,
  );
  const gtsChanges = changes.filter(([, uri]) => uri.endsWith(".gts"));
  assert.equal(new Set(gtsChanges.map(([id]) => id)).size, 2);
  assert.deepEqual(errors, []);
  console.log(
    "Independent TypeScript and GamingTS workers passed offline checks",
  );
  await page.context().setOffline(false);
  await page.route("**/tsc-*.wasm", (route) => route.fulfill({ status: 503 }));
  await page.goto(url);
  await page
    .getByRole("status")
    .filter({ hasText: "Language server unavailable" })
    .waitFor();
  console.log("WASM startup failure reported");
} catch (error) {
  const page = browser?.contexts()[0].pages()[0];
  if (page)
    console.error((await page.locator("body").innerText()).slice(0, 1200));
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
