import type {} from "@vitest/browser-playwright";
import { afterEach, beforeAll, expect, onTestFinished, test, vi } from "vitest";
import {
  cdp,
  commands,
  locators,
  page,
  server,
  userEvent,
  type Locator,
} from "vitest/browser";

declare module "vitest/browser" {
  interface LocatorSelectors {
    css(selector: string): Locator;
  }
}

locators.extend({ css: (selector) => `css=${selector}` });

const errors: string[] = [];

beforeAll(async () => {
  const session = cdp();
  session.on("Runtime.exceptionThrown", ({ exceptionDetails }) => {
    errors.push(
      exceptionDetails.exception?.description ?? exceptionDetails.text,
    );
  });
  session.on("Runtime.consoleAPICalled", ({ type, args }) => {
    if (type === "error")
      errors.push(args.map((a) => a.value ?? a.description).join(" "));
  });
  session.on("Log.entryAdded", ({ entry }) => {
    if (entry.source === "worker" && entry.level === "error")
      errors.push(entry.text);
  });
  await session.send("Runtime.enable");
  await session.send("Log.enable");
  return async () => {
    await session.send("Log.disable");
    await session.send("Runtime.disable");
  };
});

function openEditor() {
  // Each Monaco instance needs its own window and VS Code service registry.
  const iframe = document.createElement("iframe");
  iframe.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;border:0";
  iframe.src = "/index.html";
  document.body.append(iframe);
  const editor = page.frameLocator(page.elementLocator(iframe));
  return { iframe, editor, status: editor.getByRole("status") };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const editorTest = test.extend("app", async ({}, { onCleanup }) => {
  errors.length = 0;
  const { iframe, editor, status } = openEditor();
  await expect.element(status).toHaveTextContent("7.1 · WASM");
  const win = iframe.contentDocument!.defaultView!;

  const post = vi.spyOn(win.Worker.prototype, "postMessage");
  onCleanup(() => {
    expect(errors).toEqual([]);
    const versions = new Map<Worker, Set<string>>();
    const gtsWorkers = new Set<Worker>();
    for (const [index, [message]] of post.mock.calls.entries()) {
      if (message?.method !== "textDocument/didChange") continue;
      const { uri, version } = message.params.textDocument;
      const worker = post.mock.contexts[index] as Worker;
      if (uri.endsWith(".gts")) gtsWorkers.add(worker);
      const seen = versions.get(worker) ?? new Set<string>();
      const key = `${uri}#${version}`;
      expect(seen).not.toContain(key);
      seen.add(key);
      versions.set(worker, seen);
    }
    expect(gtsWorkers.size).toBe(2);
  });

  const word = (text: string) =>
    editor.css(".view-line").getByText(text, { exact: true }).first();
  return { win, editor, word };
});

editorTest(
  "jumps to a definition, renames it across files and undoes the rename",
  async ({ app }) => {
    const { win, editor, word } = app;
    vi.spyOn(win, "confirm").mockImplementation((message = "") =>
      /undo/i.test(message),
    );
    const tab = (name: string) =>
      editor.getByRole("button", { name, exact: true });
    await tab("consumer.ts").click();
    await word("Barbara").click();
    await userEvent.keyboard("{F12}");
    await expect.element(tab("example.gts")).toHaveAttribute("aria-current");
    await userEvent.keyboard("{F2}");
    await editor.css(".rename-box input:visible").fill("Example");
    await userEvent.keyboard("{Enter}");
    await expect
      .element(editor.css(".view-lines"))
      .toHaveTextContent("as Example;");
    await tab("consumer.ts").click();
    await expect.element(word("Example")).toBeVisible();
    const modifier = server.platform === "darwin" ? "Meta" : "Control";
    await userEvent.keyboard(`{${modifier}>}z{/${modifier}}`);
    await expect.element(word("Barbara")).toBeVisible();
    await tab("example.gts").click();
    await expect
      .element(editor.css(".view-lines"))
      .toHaveTextContent("as Barbara;");
  },
);

editorTest(
  "provides decorations, completions, diagnostics and signature help",
  async ({ app }) => {
    const { win, editor, word } = app;
    const suggestion = (hasText: string) =>
      editor
        .css(".suggest-widget.visible .monaco-list-row")
        .filter({ hasText })
        .first();
    const underline = editor.css(".squiggly-error").first();

    async function checkDecorations() {
      await expect.element(word("health")).toHaveStyle({ fontStyle: "italic" });
      await expect
        .element(word("catalyst"))
        .toHaveStyle({ color: "rgb(206, 145, 120)" });
      await expect
        .element(word("hydro"))
        .toHaveStyle({ color: "rgb(72, 140, 203)" });
      await expect
        .poll(() => {
          const icon = word("hydro").element().previousElementSibling;
          return icon && win.getComputedStyle(icon, "::before").content;
        })
        .toContain("data:image/svg+xml");
    }

    await checkDecorations();
    await word("health").dblClick();
    await userEvent.keyboard("heal{Control>}{Space}{/Control}");
    await suggestion("health").dblClick();
    await checkDecorations();
    await expect.element(underline).not.toBeInTheDocument();
    await word("10").dblClick();
    await userEvent.keyboard("false");
    await expect.element(underline).toBeVisible();
    await word("false").dblClick();
    await userEvent.keyboard("10");
    await expect.element(underline).not.toBeInTheDocument();

    await word("health").dblClick();
    await userEvent.keyboard("{ArrowRight}{Space}");
    await expect
      .element(editor.css(".parameter-hints-widget"))
      .toHaveTextContent("health(value: number)");
    await userEvent.keyboard("{Escape}{Backspace}{PageDown}");
    await editor
      .css(".view-line")
      .filter({ hasText: ':getVariable("foo")' })
      .first()
      .click();
    await userEvent.keyboard("{End}{Enter}:");
    await expect.element(suggestion("damage")).toBeVisible();
  },
);
