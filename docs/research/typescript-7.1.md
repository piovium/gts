# GamingTS 适配 TypeScript 7.1 与 Volar.js 3

2026-12-18 · GTS `a0d258f` · espolar 0.6.7 · TypeScript 7.1.2 · Volar 3.0.0-alpha.1

2026-12-21 补测浏览器 · GTS `e6c3521` · [ts-browser-content-mapper 0.1.0（`9e7e37f`）](https://github.com/piovium/ts-browser-content-mapper/tree/9e7e37f)

## 建议

**CLI、桌面编辑器和浏览器 Monaco 共用一个 GTS content mapper。** Node 通过 stdio 提供 mapper，浏览器通过 `ts-browser-content-mapper` 在 Worker 内注册同一套协议方法。两端都由 TS 7.1 负责项目解析、类型检查和原文位置映射。先在 web 示例中提供可选的 TS 7 Worker，验收通过前保留 TS 6 + Volar 2 作为默认实现。Volar 3 可以单独评估。

| 目标 | 建议入口 | 已验证的边界 |
| --- | --- | --- |
| CI 类型检查 | 项目安装 mapper，运行 `pnpm exec tsc --noEmit --runExternalCode` | 实测 `.gts` 属性报错、TS 导入方报错和成功退出 |
| VS Code 桌面 | TS 7 扩展注册 mapper，GTS 扩展提供 DSL 增强 | 已测原生 LSP，未实测扩展激活、信任提示或键入触发 |
| [浏览器 Monaco](#浏览器与-monaco) | Monaco Language Client 连接专用 Worker，在 WASI 中运行 TS 7.1 LSP | 临时 GTS mapper 在 Chromium 断网后通过诊断、补全、增量编辑、F12、跨文件重命名与撤销，尚未接入正式示例 |
| Zed 等 | 先直连原生 LSP，再按需提供统一的 LSP 代理 | stdio 客户端已测，未在 Zed 实机验证 |
| 可选 DTS | 使用原生声明输出，让 provider 导出公共句柄类型 | 普通导出通过，角色样例修正 provider 后通过 |

Monaco 按纯前端部署设计，静态资源加载完成后，源码和语言服务均留在浏览器。若已有远程工作区，可另用 WebSocket 接入下文的桌面 LSP 代理。

## 版本选择依据

- [TS 7.1 发布说明](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/)和[官方接入说明](https://www.typescriptlang.org/docs/handbook/content-mappers/introduction.html)确认 CLI 与语言服务器共用 content mapper。7.1.2 的 `typescript` 根入口只提供版本信息。现有 [gtsc](../../packages/tsc/src/index.ts) 依赖 `typescript/lib/tsc` 与 Volar 的 `runTsc`，[TS 插件](../../packages/typescript-language-service-plugin/src/index.ts)依赖旧 tsserver API。两者都不能靠放宽 peer 范围升级。TS 7.0 也没有这条 7.1 接入路径。
- 本仓库锁定 Volar 2.4.27，查询时 `@volar/language-core` 和 `@volar/language-server` 的 latest 为 2.4.34，next 为 3.0.0-alpha.1。[Volar v3](https://github.com/volarjs/volar.js/tree/v3.0.0-alpha.1/packages) 已移除 [@volar/typescript](https://github.com/volarjs/volar.js/commit/0d365b7)、[服务端 TS project](https://github.com/volarjs/volar.js/commit/c893a22) 和 [Monaco TS worker](https://github.com/volarjs/volar.js/commit/04f374e)。因此升级 Volar 无法接管原来由 TS 6 提供的语义服务。
- Volar 3 的价值在于[与 TS 7.1 对齐的 SpanMap](https://github.com/volarjs/volar.js/commit/83b9422)、虚拟文档和服务组合。若 DSL 独立服务增长，再考虑 `createSimpleProject`。桌面和浏览器的 TS LSP 结果都已使用原文坐标，不能再次套映射。
- 不把 `typescript-native-bridge` 作为主线。它主要为旧 JS Compiler API 提速，仍要维护旧宿主，也不能替代浏览器 Worker 或跨编辑器接入。

## 实测与复现条件

原生测试在仓库外用 pnpm 安装 `typescript@7.1.2`。临时 mapper 通过 stdio JSON-RPC 调用仓库构建出的 `transpileForVolar`。复制 `examples/provider/dist/{vm,runtime}.d.ts` 至测试项目，虚拟代码直接引用这两个模块。使用 `module: "preserve"`、`target: "esnext"`、`types: []`、`strict` 和 `skipLibCheck`，`include: ["src"]`。以下是原生与浏览器共用的最小用例，行列按代码块计算。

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

**让 Monaco 打开真正的 `.gts` 和 `.ts` 文件。** [ts-browser-content-mapper 的宿主](https://github.com/piovium/ts-browser-content-mapper/blob/9e7e37f/src/index.ts)把 TS 7.1.2 LSP、虚拟文件系统和 mapper 放在同一个专用 Worker。Monaco 通过双向 JSON-RPC 连接 LSP，TS 在转换文件时通过内存通道调用 GTS mapper。浏览器无需 Node、远程语言服务器或 SharedArrayBuffer。

原先直接用 `typescript/sync` 创建 Program 的实验验证了检查和补全，但需要自行维护 `.gts.ts`、虚拟坐标和 Program 生命周期。改用这个宿主后，导入仍写 `"./a.gts"`，客户端直接使用 `file:///workspace/a.gts`。TS 把诊断、跳转和 WorkspaceEdit 映回原文。手写 UI 时只需把 LSP 零基行列转换为 Monaco 一基行列，字符偏移均按 UTF-16 计数。

#### 在 Chromium 中验证了什么

在仓库外以 Vite 8.0.0 构建临时页面，使用本仓库的 `monaco-languageclient@10.7.0`、`vscode-languageclient@9.0.1`、`@codingame/monaco-vscode-editor-api@25.1.2` 和 [GTS 编辑器配置](../../examples/web/src/editor.ts)。沿用 TextMate 和元素装饰，用两个 Monaco model 打开上文的 `a.gts`、`b.ts`。Playwright 等待本地静态资源和字体加载完成后断网，再执行以下操作。

| 操作 | 实测结果 |
| --- | --- |
| 请求两份原文的诊断 | GTS 的 TS2345 范围为 `[2:9, 2:14)`，Monaco 在第 3 行 `[10, 15)` 列标出 `"bad"`。TS 导入方收到 TS2322 |
| 对完整属性请求 hover 和 signatureHelp | hover 给出 `value: number`，签名为 `health(value: number): AttributeReturn.Done`。尚未测空格自动触发 |
| 把 `health` 改成 `heal`，按 Ctrl+Space，双击 `health` | Monaco 菜单能补回完整属性名并保留参数。`completionItem/resolve` 在输入 `heal` 时显示 `health: () => any`，完整属性上返回正确类型，差异待排查 |
| 将 `"bad"` 改为 `10`，将 `string` 改为 `number` | GTS 红线消失，两文件的诊断都清空，全程未保存或重启 Worker |
| 在 `b.ts` 导入的 `Barbara` 上按 F12 | 编辑器切回 `a.gts` 第 2 行第 14 列，对应 LSP 的 `targetSelectionRange` 为 `[1:13, 1:20)` |
| 在 GTS 按 F2 将 `Barbara` 改为 `Example`，再撤销 | 两个文件同时更新，`b.ts` 保留 `export { Example as Barbara }`，诊断为空。启用下文的批量编辑服务后可一次撤销两份修改 |

实验调用 `transpileForVolar(content, fileName, { ...options, typeCheckingOnly: false })`，只为这个用例拆开左括号和参数，给绑定名保留独立逐字区间。正式接入仍依赖上文的通用投影和映射规范化。当前 [server.worker.ts](../../examples/web/src/server.worker.ts) 仍加载 TS 6 服务。

#### GTS mapper 与 Worker

建议在 `@gi-tcg/gts-content-mapper` 增加无 Node 依赖的 `/browser` 入口，默认导出符合 [ContentMapper](https://github.com/piovium/ts-browser-content-mapper/blob/9e7e37f/src/index.ts) 的对象。复用上文的[四个协议方法](https://github.com/piovium/ts-browser-content-mapper/blob/9e7e37f/src/protocol.ts)和 TS 7 区间序列化。

- `name` 与虚拟 tsconfig 的 `package` 一致，`version` 取包版本，`extensions` 为 `[".gts"]`。宿主为每个注册项写入虚拟 `node_modules/<name>/package.json`，把 `exec: ["browser", name]` 路由到内存中的实现。仅注册随应用打包的可信 mapper。
- `create(host)` 为每条连接创建独立的项目表。`openProject` 按 `projectHandle` 保存校验过的 `options`，`transform` 对请求中的 `fileName`、`content` 做投影，返回 `{ text, extension: ".ts", mappings, diagnostics }`。关闭项目和连接时分别释放项目和整张表。
- 示例把 provider 和 runtime 显式写入 mapper options，可省略 `dynamicConfig`。若支持逐包 `gamingTs`，将 `host.readFile` 接到 `resolveGtsConfigSync`，缺失文件按读取失败处理，沿用上文的配置指纹和监听规则。避免引入 Node 文件系统或调用默认加载 `node:path` 的异步分支。

在 `examples/web` 中新增独立的 TS 7 模块 Worker，沿用 [Vite 的 ES Worker 配置](../../examples/web/vite.config.ts)。以下是拟议入口，`gts` 和 `sourceFiles` 为待实现模块。`sourceFiles` 由主线程和 Worker 共用，键是相对 `/workspace` 的路径，值是原文。

```ts
import { createLanguageServer } from "@gytx-ai-slops/ts-browser-content-mapper";
import wasm from "@gytx-ai-slops/ts-browser-content-mapper/tsc.wasm?url";
import gts from "@gi-tcg/gts-content-mapper/browser";
import vm from "@example/provider/types/vm?raw";
import runtime from "@example/provider/types/runtime?raw";
import { sourceFiles } from "./files";

const ready = createLanguageServer({
  wasm,
  cwd: "/workspace",
  files: {
    ...sourceFiles,
    "/provider/vm.d.ts": vm,
    "/provider/runtime.d.ts": runtime,
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        module: "preserve", target: "esnext", lib: ["esnext"], types: [],
        strict: true, skipLibCheck: true, noEmit: true,
      },
      contentMappers: [{
        package: gts.name,
        extensions: gts.extensions,
        options: {
          providerImportSource: "/provider",
          runtimeImportSource: "/provider/runtime",
        },
      }],
      include: ["**/*.gts", "**/*.ts"],
    }),
  },
  mappers: [gts],
  postMessage: (message) => self.postMessage(message),
  onMapperError: (name, method, error) => console.error(name, method, error),
});

// 立即监听，WASM 就绪后按到达顺序转发，包括最早的 initialize。
self.onmessage = async ({ data }) => (await ready).send(data);
```

TS 7 的编译选项以 `/workspace/tsconfig.json` 为准。原先通过 `initializationOptions.fs` 传入的文件移到 `createLanguageServer({ files })`，`inlineGtsConfig` 移到顶层 `contentMappers[].options`。迁移[完整示例](../../examples/local/test.gts)时，除 `example.gts` 还要提供 [test2.gts](../../examples/local/test2.gts) 和 [enums.ts](../../examples/local/enums.ts)。标准库由宿主提供，第三方包仍需注入声明和解析所需的 package.json。

#### 对接现有 Monaco 客户端

1. 在启动 `MonacoVscodeApiWrapper` 前，用 `RegisteredFileSystemProvider` 和 `registerFileSystemOverlay` 注册同一份工作区文件。Monaco model 的 URI 与 Worker 路径对应，例如 `file:///workspace/b.ts`。保留 `gaming-ts` 的语法和装饰，注册 `typescript`，通过 `viewsConfig.openEditorFunc` 按目标 URI 切换或打开 model，支持跨文件 F12。可参考[宿主的 Monaco 示例](https://github.com/piovium/ts-browser-content-mapper/blob/9e7e37f/example/main.ts)。
2. 将 `@codingame/monaco-vscode-bulk-edit-service-override@25.1.2` 的默认导出作为 `getBulkEditServiceOverride` 导入，把 `...getBulkEditServiceOverride()` 合并到 `serviceOverrides`。实测默认编辑服务能应用 F2 的全部修改，但按一次 ⌘Z 只恢复当前文件，导入方仍使用新名字。
3. 在 [setupLanguageClientConfig](../../examples/web/src/editor.ts) 中保留 `WorkerDirect` 和同一 Worker 上的 `BrowserMessageReader`、`BrowserMessageWriter`。两种语言使用同一客户端，双向转发请求、响应和通知，包括服务器发起的配置请求。仅在 TS 7 分支启用 `runExternalCode`，由宿主将执行范围限定在注册表内。不要同时为这些 model 启动另一套 TS 语义服务。

```ts
// LanguageClientWrapper 10.7 的配置节选，沿用现有 languageId 和 connection。
const ts7Options = {
  clientOptions: {
    documentSelector: ["gaming-ts", "typescript"],
    workspaceFolder: { index: 0, name: "workspace", uri: WORKSPACE_URI },
    initializationOptions: { runExternalCode: true },
  },
  registerFeatures: [{
    fillClientCapabilities(caps) {
      caps.textDocument!.synchronization!.dynamicRegistration = false;
    },
    initialize() {},
    clear() {},
    getState: () => ({ kind: "static" }),
  }],
  disposeWorker: true,
} satisfies Partial<LanguageClientConfig>;
```

**只关闭文档同步的动态注册。** 上述静态 selector 已覆盖两种语言。对照实验中，允许动态注册时，将 `"bad"` 替换成 `1` 会发送两条版本同为 2 的 `didChange`，重复应用增量后触发转换异常和 TS18069。关闭后只发一条，诊断清空。用 `registerFeatures` 在 `lcWrapper.start()` 之前设置该能力。

#### 运行与回退

- **文件同步。** 编辑中的缓冲区交给语言客户端发送 `didOpen/didChange/didClose`。保存、外部更新和删除同步到两边的文件系统，Worker 内调用 `server.updateFiles({ "b.ts": text, "old.ts": null })`。可另用 MessagePort 传递文件事件，避免将控制消息发给 LSP。无需逐键重写底层文件。
- **DSL 增强。** 在客户端复用桌面端的补全过滤与触发逻辑，保留补全项的 `data` 供 resolve 原样回传。单独补齐 `:`、空格、`gtsAttribute`、裸字符串着色和 `~action` CodeLens。自定义 UI 对异步结果校验 URI 和文档版本。
- **静态部署。** 使用该包配套的 `tsc.wasm` 和 `typescript@7.1.2`，避免被工作区的 TS 6 覆盖。普通 WASI 包缺少浏览器 LSP 通道。实测 WASM 原始大小 52,692,261 字节，按需加载，静态服务器启用压缩、缓存并返回 `application/wasm`。TS 7 路径跳过 [browser.ts](../../packages/language-server/src/browser.ts) 的 CDN SDK 和手列 lib。
- **退出与恢复。** 正常退出用 `await lcWrapper.dispose()` 停止客户端并终止 Worker。分别捕获 `ready` 拒绝和宿主 `onError`，通过独立通道报告启动失败或会话中断。销毁旧客户端和 Worker 后再启动 TS 6 服务，重新打开未保存的 model。当前 TS 6 默认从 CDN 取 SDK，离线回退需预先部署或缓存这些资源。

## 实施顺序与验收

1. **先锁定共享映射。** 用 [attribute_receiver.test.ts](../../packages/transpiler/__tests__/attribute_receiver.test.ts) 等做双后端测试。检查嵌套必填项、重复属性、隐式 action、半输入、中文和 emoji、CRLF、hashbang、自动导入与超过 4 MiB 的文件。后者对应[现有 Volar 补丁](../../patches/@volar__typescript.patch)。旧路径保留补丁直到独立验证。
2. **上线 mapper 和 CI。** 先跑最小正反例，再对真实数据比较 TS 6 与 TS 7 的诊断码和原文区间。验证编辑提示不会产生额外的生成区错误、配置修改能失效、多个项目不串配置。声明输出单独验收。
3. **验证桌面编辑。** 对同一组 stdio 用例回放打开、修改、撤销、重命名与取消。用 VS Code Extension Host 验证单独打开 GTS、TS 侧导入、权限被拒、`:`、空格、格式化和装饰。按其他客户端需要引入 LSP 代理。
4. **接入 Monaco 并验证切换。** 参考宿主的 [WASI 协议测试](https://github.com/piovium/ts-browser-content-mapper/blob/9e7e37f/tests/lsp.test.ts)和 [Playwright 浏览器测试](https://github.com/piovium/ts-browser-content-mapper/blob/9e7e37f/tests/browser.ts)，把上述 GTS 用例固化到 `examples/web`。断网后检查原文范围、每个 URI 的每个修改版本只同步一次、跨文件跳转与重命名、撤销、补全详情、自动导入和声明更新。用完整示例比较两个 Worker 的冷启动、缓存启动、连续编辑延迟与峰值内存，验证加载失败回退和重复销毁重建后再切换默认实现。

若维持旧版，先以仓库当前 TS 6.0.3 为兼容基线，TS 5 需另跑矩阵。分开解析旧 SDK 与原生可执行文件，旧 Volar 依赖仅由旧入口导入。共享 parser、typing walker、printer、配置解析和 DSL 服务逻辑。版本分支只放在项目宿主、协议序列化和编辑器注册处。这样停止维护 TS 6 时可以成组移除旧适配器。
