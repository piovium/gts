import {
  GtsTranspilerError,
  parse,
  transpile,
  transpileForVolar,
  type AST,
  type TranspileOption,
} from "@gi-tcg/gts-transpiler";

export interface TranspileDiagnostic {
  message: string;
  line: number | null;
  column: number | null;
}

export interface VolarCodeMappingView {
  sourceOffset: number;
  sourceLength: number;
  generatedOffset: number;
  generatedLength: number;
}

export interface ViewTreePositional {
  text: string;
  isAutoString: boolean;
}

export interface ViewTreeNode {
  name: string;
  positionals: string[];
  positionalTokens: ViewTreePositional[];
  named: { attributes: ViewTreeNode[] } | null;
  binding?: "public" | "private";
  bindingName?: string;
  isDirectAction?: boolean;
  range?: [number, number];
}

export interface LiveCompileResult {
  ok: boolean;
  durationMs: number;
  jsCode: string;
  volarCode: string;
  mappings: VolarCodeMappingView[];
  ast: AST.Program | null;
  viewTree: ViewTreeNode[];
  error: TranspileDiagnostic | null;
}

function summarizeExpression(node: any): string {
  if (!node || typeof node !== "object") return String(node);
  switch (node.type) {
    case "Identifier":
      return /^[a-z_]/.test(node.name)
        ? `"${node.name}"`
        : node.name;
    case "Literal":
      return JSON.stringify(node.value);
    case "MemberExpression":
      return `${summarizeExpression(node.object)}.${summarizeExpression(node.property)}`;
    case "CallExpression":
      return `${summarizeExpression(node.callee)}(${(node.arguments ?? [])
        .map(summarizeExpression)
        .join(", ")})`;
    case "GTSShortcutArgumentExpression":
      return `__gts_fnArg.${node.property?.name ?? ""}`;
    case "GTSShortcutFunctionExpression":
      return node.expression
        ? `(__gts_fnArg) => ${summarizeExpression(node.body)}`
        : `(__gts_fnArg) => { ... }`;
    case "ArrayExpression":
      return `[${(node.elements ?? []).map(summarizeExpression).join(", ")}]`;
    case "ObjectExpression":
      return `{ ${(node.properties ?? []).length} props }`;
    default:
      return `<${node.type}>`;
  }
}

function buildViewTreeNode(namedAttrDef: any): ViewTreeNode {
  const attrName =
    namedAttrDef.name?.type === "Literal"
      ? String(namedAttrDef.name.value)
      : namedAttrDef.name?.name ?? "?";
  const rawPos = (namedAttrDef.body?.positionalAttributes?.attributes ??
    []) as any[];
  const positionalTokens: ViewTreePositional[] = rawPos.map((expr) => ({
    text: summarizeExpression(expr),
    isAutoString:
      expr?.type === "Identifier" && /^[a-z_]/.test(expr.name ?? ""),
  }));
  const positionals = positionalTokens.map((p) => p.text);
  const childAttrs: ViewTreeNode[] = (
    namedAttrDef.body?.namedAttributes?.attributes ?? []
  ).map(buildViewTreeNode);

  if (namedAttrDef.body?.namedAttributes?.directAction) {
    const direct = namedAttrDef.body.namedAttributes.directAction;
    const text = `(__gts_fnArg) => { ${direct.body?.length ?? 0} statements }`;
    childAttrs.push({
      name: "~action",
      positionals: [text],
      positionalTokens: [{ text, isAutoString: false }],
      named: null,
      isDirectAction: true,
      range: direct.range as [number, number] | undefined,
    });
  }

  const out: ViewTreeNode = {
    name: attrName,
    positionals,
    positionalTokens,
    named: namedAttrDef.body?.namedAttributes
      ? { attributes: childAttrs }
      : null,
    range: namedAttrDef.range as [number, number] | undefined,
  };

  if (namedAttrDef.bindingName) {
    out.binding =
      namedAttrDef.bindingAccessModifier === "private" ? "private" : "public";
    out.bindingName = namedAttrDef.bindingName.name;
  }

  return out;
}

export function extractViewTreeFromAst(ast: AST.Program): ViewTreeNode[] {
  const nodes: ViewTreeNode[] = [];
  for (const stmt of ast.body as any[]) {
    if (stmt.type === "GTSDefineStatement" && stmt.body) {
      const rootNode = buildViewTreeNode(stmt.body);
      if (stmt.range) {
        rootNode.range = stmt.range as [number, number];
      }
      nodes.push(rootNode);
    }
  }
  return nodes;
}

export function compileGtsInBrowser(
  source: string,
  options: TranspileOption & { typeCheckingOnly?: boolean } = {},
): LiveCompileResult {
  const start = performance.now();
  const runtimeImportSource =
    options.runtimeImportSource || "@gi-tcg/gts-runtime";
  const providerImportSource =
    options.providerImportSource || "@gi-tcg/core/gts";

  try {
    const ast = parse(source) as AST.Program;
    const jsResult = transpile(source, "playground.gts", {
      runtimeImportSource,
      providerImportSource,
    });
    const volarResult = transpileForVolar(source, "playground.gts", {
      runtimeImportSource,
      providerImportSource,
      typeCheckingOnly: Boolean(options.typeCheckingOnly),
    });

    const mappings: VolarCodeMappingView[] = [];
    for (const m of volarResult.mappings) {
      const count = Math.min(m.sourceOffsets.length, m.generatedOffsets.length);
      for (let i = 0; i < count; i++) {
        const len = m.lengths[i] ?? 0;
        const genLen = m.generatedLengths?.[i] ?? len;
        if (len > 0 && genLen > 0) {
          mappings.push({
            sourceOffset: m.sourceOffsets[i],
            sourceLength: len,
            generatedOffset: m.generatedOffsets[i],
            generatedLength: genLen,
          });
        }
      }
    }

    return {
      ok: true,
      durationMs: Math.max(0.1, Number((performance.now() - start).toFixed(2))),
      jsCode: jsResult.code,
      volarCode: volarResult.code,
      mappings,
      ast,
      viewTree: extractViewTreeFromAst(ast),
      error: null,
    };
  } catch (err) {
    let diag: TranspileDiagnostic;
    if (err instanceof GtsTranspilerError) {
      diag = {
        message: err.message,
        line: err.position?.start.line ?? null,
        column:
          err.position?.start.column != null
            ? err.position.start.column + 1
            : null,
      };
    } else {
      diag = {
        message: err instanceof Error ? err.message : String(err),
        line: null,
        column: null,
      };
    }

    return {
      ok: false,
      durationMs: Math.max(0.1, Number((performance.now() - start).toFixed(2))),
      jsCode: "",
      volarCode: "",
      mappings: [],
      ast: null,
      viewTree: [],
      error: diag,
    };
  }
}

export interface GtsToken {
  text: string;
  kind:
    | "plain"
    | "keyword"
    | "gts-keyword"
    | "shortcut"
    | "string"
    | "number"
    | "comment"
    | "element"
    | "type";
}

const ELEMENT_COLOR_MAP: Record<string, string> = {
  cryo: "#63bacd",
  hydro: "#488ccb",
  pyro: "#d6684b",
  electro: "#917ce8",
  anemo: "#5ca8a6",
  geo: "#d29d5d",
  dendro: "#88b750",
};

const TS_KEYWORDS = new Set([
  "import",
  "from",
  "export",
  "const",
  "let",
  "var",
  "function",
  "return",
  "if",
  "else",
  "for",
  "while",
  "switch",
  "case",
  "break",
  "continue",
  "try",
  "catch",
  "finally",
  "throw",
  "new",
  "class",
  "extends",
  "type",
  "interface",
  "satisfies",
  "void",
  "true",
  "false",
  "null",
  "undefined",
]);

const GTS_KEYWORDS = new Set([
  "define",
  "as",
  "private",
  "public",
  "protected",
  "on",
  "once",
  "when",
]);

const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\[\s\S]|[^`])*`|"(?:\\.|[^"\n])*"|'(?:\\.|[^'\n])*'|:[a-zA-Z_$][\w$]*|:\(|:\{|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g;

export function tokenizeGtsForEditor(code: string): GtsToken[] {
  const tokens: GtsToken[] = [];
  let last = 0;
  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TOKEN_RE.exec(code)) !== null) {
    if (match.index > last) {
      tokens.push({ text: code.slice(last, match.index), kind: "plain" });
    }
    const text = match[0];
    let kind: GtsToken["kind"] = "plain";

    if (text.startsWith("//") || text.startsWith("/*")) {
      kind = "comment";
    } else if (
      text.startsWith('"') ||
      text.startsWith("'") ||
      text.startsWith("`")
    ) {
      kind = "string";
    } else if (text.startsWith(":")) {
      kind = "shortcut";
    } else if (/^\d/.test(text)) {
      kind = "number";
    } else if (text.toLowerCase() in ELEMENT_COLOR_MAP) {
      kind = "element";
    } else if (GTS_KEYWORDS.has(text)) {
      kind = "gts-keyword";
    } else if (TS_KEYWORDS.has(text)) {
      kind = "keyword";
    } else if (/^[A-Z][A-Za-z0-9_]*$/.test(text)) {
      kind = "type";
    }

    tokens.push({ text, kind });
    last = match.index + text.length;
  }

  if (last < code.length) {
    tokens.push({ text: code.slice(last), kind: "plain" });
  }

  return tokens;
}

export function getElementColor(tokenText: string): string | undefined {
  return ELEMENT_COLOR_MAP[tokenText.toLowerCase()];
}

export function encodeCodeToHash(code: string): string {
  const bytes = new TextEncoder().encode(code);
  let bin = "";
  for (const b of bytes) {
    bin += String.fromCharCode(b);
  }
  return "#code=" + encodeURIComponent(btoa(bin));
}

export function decodeCodeFromHash(hash: string): string | null {
  if (!hash.startsWith("#code=")) return null;
  try {
    const b64 = decodeURIComponent(hash.slice("#code=".length));
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}
