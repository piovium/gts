# GamingTS 适配 TypeScript 7.1 与 Volar.js 3

2026-12-18 · GTS `a0d258f` · espolar 0.6.7 · TypeScript 7.1.2 · Volar 3.0.0-alpha.1

## 建议

**优先实现一个 GTS content mapper，让 CLI 和桌面编辑器共用 TS 7.1 的项目解析、类型检查与语言服务。** 同时保留现有 TS 6 + Volar 2 的浏览器 Worker，直到 TS 7 WASM 的编辑功能和性能达标。Volar 3 可以单独评估，首版无需依赖它。

| 目标 | 建议入口 | 已验证的边界 |
| --- | --- | --- |
| CI 类型检查 | 项目安装 mapper，运行 `pnpm exec tsc --noEmit --runExternalCode` | 实测 `.gts` 属性报错、TS 导入方报错和成功退出 |
| VS Code 桌面 | TS 7 扩展注册 mapper，GTS 扩展提供 DSL 增强 | 已测原生 LSP，未实测扩展激活、信任提示或键入触发 |
| 浏览器 Monaco | 近期沿用 TS 6 Worker，另做 TS 7 WASM 后端 | 真实浏览器 Worker 跑通诊断、重建与补全，未接 Monaco UI |
| Zed 等 | 先直连原生 LSP，再按需提供统一的 LSP 代理 | stdio 客户端已测，未在 Zed 实机验证 |
| 可选 DTS | 使用原生声明输出，让 provider 导出公共句柄类型 | 普通导出通过，角色样例修正 provider 后通过 |

这里假定 Monaco 要能纯前端运行。如果可以部署后端，最省维护的 TS 7 方案是用 WebSocket 接入同一个 Node LSP 入口，同时承担服务端工作区隔离、源码传输和运行成本。

## 版本选择依据

- [TS 7.1 发布说明](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/)和[官方接入说明](https://www.typescriptlang.org/docs/handbook/content-mappers/introduction.html)确认 CLI 与语言服务器共用 content mapper。7.1.2 的 `typescript` 根入口只提供版本信息。现有 [gtsc](../../packages/tsc/src/index.ts) 依赖 `typescript/lib/tsc` 与 Volar 的 `runTsc`，[TS 插件](../../packages/typescript-language-service-plugin/src/index.ts)依赖旧 tsserver API。两者都不能靠放宽 peer 范围升级。TS 7.0 也没有这条 7.1 接入路径。
- 本仓库锁定 Volar 2.4.27，查询时 `@volar/language-core` 和 `@volar/language-server` 的 latest 为 2.4.34，next 为 3.0.0-alpha.1。[Volar v3](https://github.com/volarjs/volar.js/tree/v3.0.0-alpha.1/packages) 已移除 [@volar/typescript](https://github.com/volarjs/volar.js/commit/0d365b7)、[服务端 TS project](https://github.com/volarjs/volar.js/commit/c893a22) 和 [Monaco TS worker](https://github.com/volarjs/volar.js/commit/04f374e)。因此升级 Volar 无法接管原来由 TS 6 提供的语义服务。
- Volar 3 的价值在于[与 TS 7.1 对齐的 SpanMap](https://github.com/volarjs/volar.js/commit/83b9422)、虚拟文档和服务组合。若浏览器需要从原文件反查虚拟位置，可先试 `@volar/source-map` 3。若 DSL 独立服务增长，再考虑 `createSimpleProject`。原生 LSP 结果已经使用原文坐标，不能再次套映射。
- 不把 `typescript-native-bridge` 作为主线。它主要为旧 JS Compiler API 提速，仍要维护旧宿主，也不能替代浏览器 Worker 或跨编辑器接入。

## 实测与复现条件

在仓库外用 pnpm 安装 `typescript@7.1.2` 和同版本 `@typescript/typescript-wasip1-wasm`。临时 mapper 通过 stdio JSON-RPC 调用仓库构建出的 `transpileForVolar`。复制 `examples/provider/dist/{vm,runtime}.d.ts` 至测试项目，虚拟代码直接引用这两个模块。使用 `module: "preserve"`、`target: "esnext"`、`types: []`、`strict` 和 `skipLibCheck`，`include: ["src"]`。以下是最小用例，行列按代码块计算。

```ts
// src/a.gts（计算位置时去掉这一行）
define character {
  id 1201 as Barbara;
  health "bad";
  energy 3;
};
export const n = 42;
```

```ts
// src/b.ts
import { Barbara, n } from "./a.gts";
export const value: string = n;
export { Barbara };
```

| 操作 | 结果 |
| --- | --- |
| 省略 `--runExternalCode` | TS18068，不能把未运行 mapper 当作检查成功 |
| 将现有映射展开、按虚拟起点排序后直接传入 | TS18081，冲突出现在虚拟偏移 1483 附近（具体值随生成代码变化） |
| 丢弃零长度映射，再删掉 `energy` | 仍能报错，但缺少必填属性的 TS2345 指向虚拟文件第 66 行 |
| 单独映射必填检查表达式并拆分参数 | 缺 `energy` 指到源文件 1:18 的块起点，`"bad"` 指到 3:10，导入方有 TS2322 |
| 补齐 `energy`，改用 `health 10` 和 `value: number` | `--noEmit` 退出码 0 |
| 原生 LSP 打开两文件，在未保存的 GTS 中改回错误参数 | 返回 TS2345，范围为零基 `[2:9, 2:14)`，hover 显示 `health` 接受 number，补全含 `id`、`since` 等 |
| 从 TS 跳转到 `Barbara`，在 GTS 发起 rename | 定义落在 `a.gts` 的 `[1:13, 1:20)`，rename 返回两个文件的编辑 |
| 手动请求 signatureHelp | 合并左括号和参数时为 null，拆开后返回 `health(value: number)` |

这是最小协议实验。测试中针对样例拆分了映射，未实现通用 mapper。CLI 使用 `typeCheckingOnly: true`，LSP 使用 `false`。实验环境的文件系统监听注册报错，以上只证明显式打开和请求，未验证 watch、增量构建或项目引用。

### 可选声明输出

`--declaration --emitDeclarationOnly --declarationMap` 能把简单的 `simple.gts` 输出成 `simple.d.gts.ts` 和指回原文的 map。角色例初次报 TS2527，生成代码里的 `__gts_binding_type_0` 引用了不可访问的 `unique symbol`。在[示例 provider](../../examples/provider/vm.ts) 的声明副本里追加 `export type { CharacterHandle };` 后，得到 `a.d.gts.ts` 和 map，声明引用 `CharacterHandle<never>`。

因此可把“provider 导出所有公开绑定涉及的可命名类型”作为声明模式的约定。还需用真实 provider 验证其他 handle、包 exports、消费端解析和声明体积。默认保留 `.gts` 导入。只有发布物确实按文件输出 JS 时再配置 `outputExtensions` 和 `rewriteRelativeImportExtensions`。官方文档中的 Ember 同样使用 `.gts`，同项目需用互斥的 include 范围避免冲突。现有 unplugin 继续负责运行时代码生成。

## 共享实现与 espolar

从 [transpiler 入口](../../packages/transpiler/src/index.ts) 出发，保留运行时 `transpile`。把现有 `transpileForVolar` 内部的 `parseLoose → walker → espolar → applyReplacements` 抽出为唯一的类型投影函数，例如 `projectGts(source, filename, config)`。旧函数变为兼容包装。建议的内部数据形状如下。

```ts
interface Projection {
  text: string;
  segments: Segment[];
  diagnostics: GtsDiagnostic[];
  decorations: GtsDecoration[];
}

interface Segment {
  virtualStart: number;
  virtualEnd: number;
  originalStart: number;
  originalEnd: number;
  kind: "verbatim" | "atom" | "alias";
  features: number;
}
```

所有范围为 UTF-16 半开区间。投影函数不导入 TS、LSP 或 Volar 运行时。配置、文件系统和项目版本由宿主传入。装饰信息保存原文范围以及 `gtsAttribute`、`literalFromId`、`directActionStub` 等语义，供两种宿主复用。必要时保留生成范围供 token 合并。不要把这些标记编码进 TS 的 feature 位。

### espolar 只负责可靠的打印区间

1. [espolar 的 mappings.ts](https://github.com/piovium/espolar/blob/b6a331b/src/mappings.ts) 已有 `InternalMapping<Data>`。开放原始区间输出或映射回调，让 `print()` 与旧 `toVolarMapping` 复用同一打印过程。可先保留旧返回类型，在 GTS 侧展开数组做过渡。
2. 在合并前区分原文复制、替换和生成边界。现有合并检查两边等长、相邻和 data 兼容，无法保证文本相同。只合并类型、用途相同的连续原文片段。为需要精确编辑的标识符保留独立边界。生成的类型标注留空。
3. GTS 负责 [replacements](../../packages/transpiler/src/transform/volar/replacements.ts) 和 [walker](../../packages/transpiler/src/transform/volar/walker.ts) 的语义。在替换时记录局部区间，按最终位置平移两端，避免全文件 `indexOf(needle)` 匹配错误或返回 -1。espolar 无需了解 `checkRequired`、VM 或 TS 协议。
4. 旧 Volar 2 适配器从同一次打印收集旧版专用锚点，按需还原 `CodeMapping.data` 和数组。不要从有损的 TS 元组逆推旧锚点。TS 7 适配器只序列化规范化区间，Volar 3 直接消费对应的对象结构。

### 为什么不能只转换数组格式

对 `examples/local/test.gts` 运行现有转译器，使用该目录的 provider 配置，逐个展开每条映射的全部 offset。这里统计 UTF-16 长度。

| 模式 | 虚拟文本长度 | 展开后区间 | 零虚拟长度 | 等长但文本不同 |
| --- | ---: | ---: | ---: | ---: |
| 检查 | 62,596 | 406 | 289 | 26 |
| 编辑 | 92,684 | 433 | 289 | 26 |

[TS 7.1 协议](https://www.typescriptlang.org/docs/handbook/content-mappers/implementation.html)按 `[virtualStart, virtualLength, originalStart, originalLength, kind, features?]` 发送。虚拟区间必须有序、互不重叠、两端合法，原文允许一对多。零长度本身合法，重复锚点与相邻区间的组合须单独处理。精确写回要求 `Verbatim`，只能给逐字相同的片段。变形的整体用 `Atom`，同一实体的不同名字才用 `Alias`。

| 当前生成模式 | TS 7 处理 |
| --- | --- |
| `health "bad"` 变成 `health("bad")` | `health` 和 `"bad"` 分别逐字映射，空格到 `(` 用独立 Atom 开启 SignatureHelp。这样错误不吞空格，参数内部也能查签名 |
| `Barbara: __gts_binding_type_0` | 仅名字逐字映射，保证跨文件 rename 能写回 |
| 必填属性 | 把 `exitVM` 已知的 `needleString` 映到 `errorRange`，用 Atom 且 features 为 0 |
| 接收者错误、隐式 action | 将合成接收者单独映到属性名或 action，真实名称保留独立映射，避免对 `obj` 和 `obj.` 生成相互重叠的长区间 |
| 自动导入、缺失参数、输入中的 `:` | 单独验证插入位置与光标映射，不能把 Volar 2 的 `+1` 规则直接复制过来 |

`features: 0` 仍会有诊断。空白生成区域中的错误也可能暴露给用户。优先修正生成逻辑和位置，已知可忽略的错误才使用范围和错误码限定的 `diagnosticDirectives`。禁用 TS Formatting，继续用 Prettier。特性选择和结果过滤分开处理。

## CLI 与项目配置

建议新增 `@gi-tcg/gts-content-mapper`，只包含协议适配、配置读取和共享投影的调用。以下是拟议的包清单节选，包名尚未发布。

```json
{
  "name": "@gi-tcg/gts-content-mapper",
  "typescript": {
    "contentMapper": {
      "extensions": [".gts"],
      "exec": ["node", "dist/mapper.js"],
      "compilerOptions": [],
      "dynamicConfig": true
    }
  }
}
```

使用方在 `tsconfig.json` **顶层**配置。若与 TS 6 共存，提取公共 base，TS 7 独立入口继承它，避免旧工具误读。VS Code 默认项目发现优先使用标准文件名。

```json
{
  "compilerOptions": { "strict": true, "noEmit": true },
  "contentMappers": [{ "package": "@gi-tcg/gts-content-mapper" }],
  "include": ["src/**/*.ts", "src/**/*.gts"]
}
```

仅对可信项目显式使用 `--runExternalCode`。mapper 是外部进程，不能由 `gtsc` 默认替工作区授权。CI 可直接调用项目的 `tsc`，无需再给 TS 7 做编译器补丁。若保留 `gtsc` 命令，按项目解析版本，TS 6 延迟加载原入口，TS 7.1+ 透传参数和退出码，缺 mapper 时明确提示，防止漏检。

按 [7.1.2 随包 schema](https://github.com/microsoft/TypeScript/blob/715a8bf8d11b6ffac48be74167ea8caefa09e7a7/packages/typescript/schemas/contentmapper.schema.json) 实现四个请求。stdout 仅用于协议，日志走 stderr。

- `initialize` 协商 `utf-16`，返回诊断来源 `gts`。
- `openProject` 以 `projectHandle` 隔离选项。现有 [config.ts](../../packages/transpiler/src/config.ts) 按文件向上找第一个有 `gamingTs` 的 package.json，内联配置优先。不能只读取 tsconfig 同级包。动态配置需要稳定的 `configIdentity` 和 `watchedFiles`。建议发现项目内包根并允许显式补充外部包根，预读这些包及其祖先配置，按规范化路径和内容计算指纹。验证新嵌套包和跨包导入的失效行为，发现未纳入指纹的配置时应提示重新加载并补充包根，防止静默使用过期类型。若完全由 mapper options 指定 provider/runtime，且不再读外部配置，可去掉 dynamicConfig。
- `transform` 用请求中的 `content`，保留未保存改动。返回 `{ text, extension: ".ts", mappings, diagnostics }`。转译错误转换为原文 `start/length/code/messageText`，不要只返回空文件。协议没有逐次声明 CLI 或编辑器意图的字段，建议默认保留编辑提示，比较两模式诊断后再为独立 CI 配置开放精简选项。
- `closeProject` 清理对应句柄并返回 null。缓存须区分源码版本、配置、生成模式和转译器版本。同一进程可同时服务多个项目。

## 编辑器

### VS Code

[现有扩展](../../packages/vscode/src/extension.ts) 在模块加载时执行 [patchTypeScriptExtension](../../packages/vscode/src/patch.ts)，并通过 manifest 注册旧插件。必须先把补丁移出模块顶层，再做后端选择。TS 7 路径不加载旧 TS SDK、旧语义服务或读文件补丁。

1. 保留 `gaming-ts`、TextMate、装饰和 Prettier。按[官方扩展接入示例](https://www.typescriptlang.org/docs/handbook/content-mappers/implementation.html#editor-extension)，激活 `TypeScriptTeam.native-preview` 并检测 `registerContentMappers`。传入本扩展 ID 和 `[{ extensions: [".gts"] }]`。配置项目仍需 tsconfig，单文件场景用 `inferredProjectContribution` 指向扩展自带的 mapper。检查工作区信任、mapper 授权和 `js/ts.contentMappers.enabled`。拒绝执行时保留安全的语法功能。
2. [原生扩展 API](https://github.com/microsoft/TypeScript/blob/715a8bf8d11b6ffac48be74167ea8caefa09e7a7/packages/typescript/src/vscode/extensionApi.ts) 的 `registerLspMiddleware` 可修改响应。按 URI 限制到 GTS，过滤 `__gts_*`、内部元数据并保留 completion resolve 数据。它无法添加请求触发字符。用 GTS 客户端的触发器在 `:`、属性后的空格主动请求补全或签名，必要时用 SDK API 连接查询，避免递归调用自身 provider。
3. 将[现有服务](../../packages/language-server/src/services/index.ts)中的补全筛选、触发判断、属性与裸字符串着色、`~action` CodeLens 提取为共享函数。让原生 TS 提供基础语义。补充 token 时统一 legend、去除重叠，必要时只在客户端做装饰。避免两个独立语义服务重复返回诊断或编辑。mapper 自定义数据不会自动穿过 TS LSP，客户端可按文档版本用同一投影库重算装饰，先测开销。

### 其他编辑器与完整 Language Server

实测以 `tsc --lsp --stdio` 启动，在客户端发送 `initialize` 时设置 `initializationOptions.runExternalCode: true`，然后发送 `initialized` 和两份 `didOpen`。未设置时该测试客户端收到 TS18068。此开关允许执行外部代码，只能在用户信任工作区和配置的 mapper 后传入。不要将 CLI 的 `--runExternalCode` 拼接到 LSP 子命令。

- 首先提供直接连接示例。让客户端把 `.gts` 与相关 TS/JS 文档交给同一服务，支持未保存的跨文件状态。处理配置请求、动态注册和诊断，避免另一 TS 服务重复接管文档。Zed 可通过[语言扩展](https://zed.dev/docs/extensions/languages)定义后缀、语法和启动配置。
- 若要求与 VS Code 同等的 DSL 功能，让已有 `gts-language-server --stdio` 在 TS 7 模式下启动一个原生 LSP 子进程。对外只暴露一个 LSP 端点，透传普通请求和服务端反向请求，合并静态与动态触发字符，处理取消、诊断、进程退出和重启。只对 GTS 请求补充共享的 DSL 功能。测试 `:` 能否在映射后的成员访问位置用手动触发完成补全，再决定是否需重写请求上下文。避免二次映射 WorkspaceEdit。
- TS 6 路径继续用 [Node Volar server](../../packages/language-server/src/node.ts)。对非 VS Code 客户端，须为目前必填的 `initializationOptions.typescript.tsdk` 补上项目内解析和明确错误提示。

### 浏览器与 Monaco

现有 [web 示例](../../examples/web/src/editor.ts) 已使用 monaco-languageclient、WorkerDirect、虚拟 tsconfig 和 provider 声明。保留消息通道与文件注入接口即可。[browser.ts](../../packages/language-server/src/browser.ts) 中的 `loadTsdkByUrl`、`createTypeScriptProject` 和手列 lib 依赖旧 API，不能只替换 CDN 版本。当前 `inlineCompilerOptions` 被解构但未应用，建议明确以虚拟 tsconfig 为准。

**浏览器实测**使用独立模块 Worker、本地 HTTP、无后端计算。将 TS 7.1.2 和转译器打入 Worker，使用同版本 [WASM 实验包](https://github.com/microsoft/TypeScript/blob/715a8bf8d11b6ffac48be74167ea8caefa09e7a7/packages/typescript-wasip1-wasm/README.md) 的 `lib/tsc.wasm`，原始大小 53,672,775 字节。通过下列关键调用验证，省略初始化和清理代码。

```ts
import { API, ModuleKind, ScriptTarget } from "typescript/sync";
import { instantiateWasm, WasmTransport } from "typescript/wasm";

const module = await WebAssembly.compileStreaming(fetch("/tsc.wasm"));
const transport = new WasmTransport({ instance: await instantiateWasm(module), cwd: "/" });
transport.setFile("/vm.d.ts", vmDeclarations);
transport.setFile("/runtime.d.ts", runtimeDeclarations);
transport.setFile("/a.gts.ts", projection.text);
transport.setFile("/b.ts", consumer);
const api = new API({ transport });
const program = api.createProgram(["/a.gts.ts", "/b.ts"], {
  module: ModuleKind.Preserve,
  target: ScriptTarget.ESNext,
  types: [],
  strict: true,
  skipLibCheck: true,
  noEmit: true,
  allowArbitraryExtensions: true,
});
const diagnostics = program.getSemanticDiagnostics();
const service = program.getProject().languageService;
const items = service.getCompletionsAtPosition("/a.gts.ts", virtualOffset);
```

- 在 JS 中使用编辑模式生成虚拟 TS，`/b.ts` 保留 `"./a.gts"` 导入。上述选项下能解析到 `/a.gts.ts`，获得 TS2345 和 TS2322。改正两文件后重新创建 Program，诊断清空。在生成代码的 `.health(` 成员位置补全得到 `health`、`energy` 等和需过滤的 `~meta`。这里传入已解析的数值枚举。实测直接传 `"preserve"` 和 `"esnext"` 给此 API 会导致 WASM 请求 panic。
- 浏览器没有 Node 子进程，不能沿用 stdio mapper。WASM API 的位置在虚拟文件，需用同一份区间映射请求和结果，维护 `.gts ↔ .gts.ts` URI 表，显式处理真实同名文件冲突。尚需覆盖 NodeNext、paths、项目引用和依赖声明。原生 WASI 命令可运行 LSP 不等于浏览器里的 `WasmTransport` 能直接处理 LSP。
- 下一步在现有 Worker 封装相同接口，按文档版本更新 snapshot，丢弃过期请求，释放旧 Program 和 API。补测 hover、定义、引用、rename、签名、自动导入及增量编辑。7.1.2 的 JS LanguageService API 只覆盖部分操作，不能假设与 LSP 一一对应。测量低端设备首载、缓存后启动、连续编辑延迟和峰值内存，再决定是否切换。保留本地 TS 6 后端可避免首版丢失功能。

## 实施顺序与验收

1. **先锁定共享映射。** 用 [attribute_receiver.test.ts](../../packages/transpiler/__tests__/attribute_receiver.test.ts) 等做双后端测试。检查嵌套必填项、重复属性、隐式 action、半输入、中文和 emoji、CRLF、hashbang、自动导入与超过 4 MiB 的文件。后者对应[现有 Volar 补丁](../../patches/@volar__typescript.patch)。旧路径保留补丁直到独立验证。
2. **上线 mapper 和 CI。** 先跑最小正反例，再对真实数据比较 TS 6 与 TS 7 的诊断码和原文区间。验证编辑提示不会产生额外的生成区错误、配置修改能失效、多个项目不串配置。声明输出单独验收。
3. **验证桌面编辑。** 对同一组 stdio 用例回放打开、修改、撤销、重命名与取消。用 VS Code Extension Host 验证单独打开 GTS、TS 侧导入、权限被拒、`:`、空格、格式化和装饰。按其他客户端需要引入 LSP 代理。
4. **独立评估浏览器。** 将上述浏览器用例接入 Monaco，在同一套交互测试下比较两个 Worker。TS 7 语义与性能未达标前继续发布 TS 6 Worker。

若维持旧版，先以仓库当前 TS 6.0.3 为兼容基线，TS 5 需另跑矩阵。分开解析旧 SDK 与原生可执行文件，旧 Volar 依赖仅由旧入口导入。共享 parser、typing walker、printer、配置解析和 DSL 服务逻辑。版本分支只放在项目宿主、协议序列化和编辑器注册处。这样停止维护 TS 6 时可以成组移除旧适配器。
