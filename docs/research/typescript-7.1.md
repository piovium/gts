# GamingTS 适配 TypeScript 7.1 与 Volar.js 3

2026-12-18 · GTS `a0d258f` · espolar 0.6.7 · TypeScript 7.1.2 · Volar 3.0.0-alpha.1

2026-12-21 补测浏览器 · GTS `e6c3521` · [ts-browser-content-mapper 0.1.0（`9e7e37f`）](https://github.com/piovium/ts-browser-content-mapper/tree/9e7e37f)

## 接入状态

**CLI、桌面编辑器和浏览器 Monaco 共用一个 GTS content mapper。** Node 通过 stdio 提供 mapper，浏览器通过 `ts-browser-content-mapper` 在 Worker 内注册同一套协议方法。两端都由 TS 7.1 负责项目解析、类型检查和原文位置映射。先在 web 示例中提供可选的 TS 7 Worker，验收通过前保留 TS 6 + Volar 2 作为默认实现。TS 7 路径由 Volar 3 提供 GTS 专属服务，桌面 stdio 和浏览器 Worker 共用同一套 LSP 合并逻辑。

| 目标 | 入口 | 已验证的边界 |
| --- | --- | --- |
| CI 类型检查 | 项目安装 mapper，运行 `pnpm exec tsc --noEmit --runExternalCode` | 实测 `.gts` 属性报错、TS 导入方报错和成功退出 |
| VS Code 桌面 | TS 7 扩展注册 mapper，Volar 3 通过 IPC 提供 DSL 增强 | 已在隔离的 Extension Host 验证原生扩展激活和 `~action` CodeLens，工作区授权和完整编辑流程待验 |
| [浏览器 Monaco](#浏览器与-monaco) | Monaco Language Client 连接专用 Worker，在 WASI 中运行 TS 7.1 LSP | 正式示例已在 Chromium 断网后通过诊断、补全、增量编辑、F12、跨文件重命名与撤销，另测了 WASM 加载失败回退 |
| Zed 等 | 使用 `gts-language-server --stdio --ts7` | stdio 客户端已测，未在 Zed 实机验证 |
| 可选 DTS | 使用原生声明输出，让 provider 导出公共句柄类型 | 普通导出通过，角色样例修正 provider 后通过 |

Monaco 按纯前端部署设计，静态资源加载完成后，源码和语言服务均留在浏览器。若已有远程工作区，可另用 WebSocket 接入下文的桌面 LSP 代理。

## 本地运行

当前使用两个同级目录的 `file:` 依赖。[transpiler](../../packages/transpiler/package.json) 需要新版 `../espolar` 的区间映射和 `toVolarMapping`，浏览器和 mapper 需要 `../ts-browser-content-mapper` 的构建产物。分别安装好这两个仓库的依赖后，在 GTS 根目录执行以下命令。修改上游后需要重新构建上游，再执行 GTS 的安装和构建。

```sh
pnpm --dir ../espolar typecheck
pnpm --dir ../espolar build
pnpm --dir ../ts-browser-content-mapper build
pnpm install
pnpm build
pnpm exec vitest --run
pnpm exec gtsc -p examples/local/tsconfig.json
pnpm --filter @gi-tcg/gts-content-mapper check:example
pnpm --filter web dev
```

- 项目根目录保留 TS 6。示例检查从 mapper 包调用固定的 TS 7.1.2，使用 [tsconfig.ts7.json](../../examples/local/tsconfig.ts7.json) 和已构建的 provider 声明。`check:example` 显式允许执行本地 mapper，仅在信任这些代码时运行。
- 打开 Vite 输出的地址，默认使用 TS 6 + Volar。点 **Try TS 7.1** 或访问 `/?ts=7` 启用 WASM。切换链接会重新加载页面，示例数据保存在内存中。
- 运行 `pnpm --filter web test:browser` 会构建并预览生产页面。使用 Playwright 的 Chromium，或设置 `CHROMIUM_PATH` 指向本机可执行文件。
- 在切换到已发布依赖前，CI 同样需要准备这两个同级目录。仅拉取 GTS 无法完成安装。

## 版本选择依据

- [TS 7.1 发布说明](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/)和[官方接入说明](https://www.typescriptlang.org/docs/handbook/content-mappers/introduction.html)确认 CLI 与语言服务器共用 content mapper。7.1.2 的 `typescript` 根入口只提供版本信息。[gtsc 的 TS 6 分支](../../packages/tsc/src/index.ts) 依赖 `typescript/lib/tsc` 与 Volar 的 `runTsc`，[TS 插件](../../packages/typescript-language-service-plugin/src/index.ts)依赖旧 tsserver API。两者都不能靠放宽 peer 范围升级。TS 7.0 也没有这条 7.1 接入路径。
- TS 6 路径锁定 Volar 2.4.27，TS 7 路径通过包别名引入 3.0.0-alpha.1。最初查询时 `@volar/language-core` 和 `@volar/language-server` 的 latest 为 2.4.34，next 为 3.0.0-alpha.1。[Volar v3](https://github.com/volarjs/volar.js/tree/v3.0.0-alpha.1/packages) 已移除 [@volar/typescript](https://github.com/volarjs/volar.js/commit/0d365b7)、[服务端 TS project](https://github.com/volarjs/volar.js/commit/c893a22) 和 [Monaco TS worker](https://github.com/volarjs/volar.js/commit/04f374e)。因此升级 Volar 无法接管原来由 TS 6 提供的语义服务。
- Volar 3 的价值在于[与 TS 7.1 对齐的 SpanMap](https://github.com/volarjs/volar.js/commit/83b9422)、虚拟文档和服务组合。独立服务使用 `createSimpleProject([])`，合并服务使用 `createLanguageService`，两者都直接处理 GTS 原文。桌面和浏览器的 TS LSP 结果都已使用原文坐标，不能再次套映射。
- 不把 `typescript-native-bridge` 作为主线。它主要为旧 JS Compiler API 提速，仍要维护旧宿主，也不能替代浏览器 Worker 或跨编辑器接入。

## 早期协议实验与复现条件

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

现在示例 provider 已导出 `CharacterHandle`、`CharacterSkillHandle` 和 `SummonHandle`。对 `tsconfig.ts7.json` 追加 `--noEmit false --declaration --emitDeclarationOnly --declarationMap --outDir <目录>` 可生成 `test.d.gts.ts`、`test2.d.gts.ts` 和对应的 map。还需用真实 provider 验证其他 handle、包 exports、消费端解析和声明体积。默认保留 `.gts` 导入。只有发布物确实按文件输出 JS 时再配置 `outputExtensions` 和 `rewriteRelativeImportExtensions`。官方文档中的 Ember 同样使用 `.gts`，同项目需用互斥的 include 范围避免冲突。现有 unplugin 继续负责运行时代码生成。

## 共享实现与 espolar

[transpiler](../../packages/transpiler/src/index.ts) 新增 `projectGts(source, filename, options)`，与 `transpileForVolar` 共用宽松解析、[类型生成与打印配置](../../packages/transpiler/src/transform/volar/index.ts)。运行时 `transpile` 接口保持不变。

1. 两个分支共用 espolar 的 `print`。`PrintResult.mappings` 统一返回 `Mapping<Data>[]`，每项记录原文和生成文本的起止位置及元数据，额外映射追加在数组末尾。Volar 2 保留默认合并策略，调用 `mappings.map(toVolarMapping)` 转换格式。TS 7 通过 `combineMappingData: () => DO_NOT_COMBINE` 保留逐次写入的边界，分别识别等长替换和原文复制。
2. [类型片段](../../packages/transpiler/src/transform/volar/replacements.ts)记录必填检查参数的局部偏移和长度。[打印器](../../packages/transpiler/src/transform/volar/printer.ts)在实际写入时确定最终偏移，接收者也按对应的 AST 节点定位。这样代码里的同名字符串不会影响诊断。
3. [投影](../../packages/transpiler/src/transform/volar/projection.ts)输出 `text`、`segments` 和 `decorations`。区间使用 UTF-16 半开坐标，区分 `verbatim` 和 `atom`，用途分为普通源码、签名、补全和诊断。装饰保留 `gtsAttribute`、`literalFromId` 和 `directActionStub` 的原文范围。转译异常交给 mapper 转成原文诊断。
4. Volar 2 单独保留旧版锚点。TS 7 只消费按虚拟起点排序的区间，跳过旧锚点和无源码写入时覆盖整个 Program 的兜底映射。[投影测试](../../packages/transpiler/__tests__/projection.test.ts)比较两端生成的类型文本，验证区间边界、顺序和逐字内容。

### 为什么不能只转换数组格式

对 `examples/local/test.gts` 运行改造前的转译器，使用该目录的 provider 配置，逐个展开每条映射的全部 offset。这里统计 UTF-16 长度。

| 模式 | 虚拟文本长度 | 展开后区间 | 零虚拟长度 | 等长但文本不同 |
| --- | ---: | ---: | ---: | ---: |
| 检查 | 62,596 | 406 | 289 | 26 |
| 编辑 | 92,684 | 433 | 289 | 26 |

[TS 7.1 协议](https://www.typescriptlang.org/docs/handbook/content-mappers/implementation.html)按 `[virtualStart, virtualLength, originalStart, originalLength, kind, features?]` 发送。虚拟区间必须有序、互不重叠、两端合法，原文允许一对多。零长度本身合法，重复锚点与相邻区间的组合须单独处理。精确写回要求 `Verbatim`，只能给逐字相同的片段。变形的整体用 `Atom`，同一实体的不同名字才用 `Alias`。

| 当前生成模式 | TS 7 处理 |
| --- | --- |
| `health "bad"` 变成 `health("bad")` | `health` 和 `"bad"` 分别逐字映射，空格到 `(` 用独立 Atom 开启 SignatureHelp。这样错误不吞空格，参数内部也能查签名 |
| `Barbara: __gts_binding_type_0` | 仅名字逐字映射，保证跨文件 rename 能写回 |
| 必填属性 | 把 `exitVM` 的必填检查参数映到 `errorRange`，用 Atom 且 features 为 0 |
| 接收者错误、隐式 action | 将合成接收者单独映到属性名或 action，真实名称保留独立映射，避免对 `obj` 和 `obj.` 生成相互重叠的长区间 |
| 在 action 中刚输入 `:` | 为合成的 `__gts_fnArg.` 末尾单独保留零长 Verbatim，映回冒号后方，仅启用 Completion。相邻换行的映射落在分号后，不能用它查询成员 |
| 自动导入、缺失参数 | 单独验证插入位置与光标映射，不能把 Volar 2 的 `+1` 规则直接复制过来 |

`features: 0` 仍会有诊断。空白生成区域中的错误也可能暴露给用户。优先修正生成逻辑和位置，已知可忽略的错误才使用范围和错误码限定的 `diagnosticDirectives`。禁用 TS Formatting，继续用 Prettier。特性选择和结果过滤分开处理。

## CLI 与项目配置

[`@gi-tcg/gts-content-mapper`](../../packages/content-mapper/package.json) 提供 Node stdio 和浏览器两个入口。当前包清单节选如下。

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

仅对可信项目显式使用 `--runExternalCode`。mapper 是外部进程，不能由 `gtsc` 默认替工作区授权。CI 可直接调用项目的 `tsc`，无需再给 TS 7 做编译器补丁。[`gtsc`](../../packages/tsc/src/index.ts) 从项目目录、工作目录和自身依次解析 TypeScript。TS 6 延迟加载 Volar，TS 7.0 提示升级，TS 7.1+ 透传参数和退出码。它不会注入 `contentMappers`。未配置 mapper 的项目可能漏检 `.gts`，接入时用 `--listFiles` 核对。

按 [7.1.2 随包 schema](https://github.com/microsoft/TypeScript/blob/715a8bf8d11b6ffac48be74167ea8caefa09e7a7/packages/typescript/schemas/contentmapper.schema.json) 实现四个请求。stdout 仅用于协议，日志走 stderr。

- `initialize` 协商 `utf-16`，返回诊断来源 `gts`。
- `openProject` 以 `projectHandle` 隔离选项。[Node 配置读取](../../packages/content-mapper/src/project.ts)对 tsconfig 目录树内现有的 package.json 和祖先配置建立快照，包含现有 GTS 文件到项目根之间尚不存在的 package.json 路径，返回 `configIdentity` 和 `watchedFiles`。按文件向上查找最近的 `gamingTs`，显式 options 优先。两个模块都指定时跳过扫描。浏览器只使用内联配置和默认值。
- `transform` 使用请求携带的未保存 `content`，以 `typeCheckingOnly: false` 生成编辑提示，返回 `.ts` 文本和映射。转译失败时返回原文诊断。[协议实现](../../packages/content-mapper/src/connection.ts)在 `closeProject` 释放句柄。
- 当前扫描跳过隐藏子目录、符号链接目录和 node_modules。新建目录未包含在快照中，必要时重开项目。外部包根、无 tsconfig 的推断项目未覆盖全部就近配置，优先在配置项目中显式指定 `providerImportSource` 和 `runtimeImportSource`。

## 编辑器

### VS Code

[扩展入口](../../packages/vscode/src/extension.ts)先检查工作区信任，再选择后端。未受信任时跳过语义服务。旧版的 [TypeScript 扩展补丁](../../packages/vscode/src/patch.ts)仅在 TS 6 路径执行。

- 启用 `TypeScriptTeam.native-preview` 的 `js/ts.experimental.useTsgo`，保留 `js/ts.contentMappers.enabled`。[原生入口](../../packages/vscode/src/native.ts)调用 `registerContentMappers` 注册 `.gts`。配置项目在标准 `tsconfig.json` 中声明 mapper，推断项目使用扩展自带的 `dist/mapper.js`。外部代码授权由原生扩展管理。
- [Volar 3 服务](../../packages/language-server/src/dsl.ts)通过 IPC 提供 `~action` CodeLens 和语义标记。原生扩展管理 TS 的高亮图例，GTS 客户端单独请求额外标记并[渲染样式](../../packages/language-client-code/src/ts7.ts)，避免两个高亮提供者互相覆盖。客户端保留键入触发和原生扩展补全中间件，无需解析 GTS。
- 隔离的 Extension Host 已验证原生扩展激活、GamingTS 文档识别和 `~action` CodeLens。在未受信任的测试工作区，扩展识别语言并跳过语义服务。仍需在实际授权项目中验证跨文件操作、键入触发和 Prettier。

### 其他编辑器与完整 Language Server

在项目目录启动 [gts-language-server](../../packages/language-server/bin/gts-language-server.js)。客户端将 `.gts` 识别为 `gaming-ts`，使用 UTF-16 坐标。

| 启动命令 | 使用场景 |
| --- | --- |
| `gts-language-server --stdio --ts7` | 项目安装 TypeScript 7.1+ 和 mapper。在同一连接打开 GTS 和相关 TS/JS 文件，支持跨文件编辑 |
| `gts-language-server --stdio --gts-only` | 仅启用 Volar 3。提供属性和裸字符串高亮、隐式 action CodeLens、转译错误，无需 TS SDK |
| `gts-language-server --stdio` | 原有 TS 6 + Volar 2 服务，传入 `initializationOptions.typescript.tsdk` |

TS 7 模式从工作目录解析项目中的 TypeScript 并启动 `tsc --lsp --stdio`。只在信任项目编译器和 mapper 时使用，并由客户端显式设置 `initializationOptions.runExternalCode: true`。服务不会开启外部代码执行权限。项目的 `tsconfig.json` 仍需声明 `contentMappers`。不要另起一份 TS 服务同时接管这些文档。

[合并逻辑](../../packages/language-server/src/ts7.ts)保留 TS 的图例索引，追加 GTS 标记和修饰符，合并全文与范围请求。主题可为 `*.gtsAttribute` 配置斜体。冒号与空格分别触发补全和签名，TS 的跳转和编辑坐标直接透传。合并模式下由 mapper 统一报告转译错误，避免重复诊断。独立模式由 [GTS 服务插件](../../packages/language-server/src/ts7/plugin.ts) 报告相同错误。[stdio 测试](../../packages/language-server/__tests__/stdio.test.ts)覆盖两种模式。

### 浏览器与 Monaco

**让 Monaco 打开真正的 `.gts` 和 `.ts` 文件。** [ts-browser-content-mapper 的宿主](https://github.com/piovium/ts-browser-content-mapper/blob/9e7e37f/src/index.ts)把 TS 7.1.2 LSP、虚拟文件系统和 mapper 放在同一个专用 Worker。Monaco 通过双向 JSON-RPC 连接 LSP，TS 在转换文件时通过内存通道调用 GTS mapper。浏览器无需 Node、远程语言服务器或 SharedArrayBuffer。

原先直接用 `typescript/sync` 创建 Program 的实验验证了检查和补全，但需要自行维护 `.gts.ts`、虚拟坐标和 Program 生命周期。改用这个宿主后，导入仍写 `"./a.gts"`，客户端直接使用 `file:///workspace/a.gts`。TS 把诊断、跳转和 WorkspaceEdit 映回原文。手写 UI 时只需把 LSP 零基行列转换为 Monaco 一基行列，字符偏移均按 UTF-16 计数。

#### 早期 Chromium 实验

在仓库外以 Vite 8.0.0 构建临时页面，使用本仓库的 `monaco-languageclient@10.7.0`、`vscode-languageclient@9.0.1`、`@codingame/monaco-vscode-editor-api@25.1.2` 和 [GTS 编辑器配置](../../examples/web/src/editor.ts)。沿用 TextMate 和元素装饰，用两个 Monaco model 打开上文的 `a.gts`、`b.ts`。Playwright 等待本地静态资源和字体加载完成后断网，再执行以下操作。

| 操作 | 实测结果 |
| --- | --- |
| 请求两份原文的诊断 | GTS 的 TS2345 范围为 `[2:9, 2:14)`，Monaco 在第 3 行 `[10, 15)` 列标出 `"bad"`。TS 导入方收到 TS2322 |
| 对完整属性请求 hover 和 signatureHelp | hover 给出 `value: number`，签名为 `health(value: number): AttributeReturn.Done`。正式示例已补测空格触发 |
| 把 `health` 改成 `heal`，按 Ctrl+Space，双击 `health` | Monaco 菜单能补回完整属性名并保留参数。`completionItem/resolve` 在输入 `heal` 时显示 `health: () => any`，完整属性上返回正确类型，差异待排查 |
| 将 `"bad"` 改为 `10`，将 `string` 改为 `number` | GTS 红线消失，两文件的诊断都清空，全程未保存或重启 Worker |
| 在 `b.ts` 导入的 `Barbara` 上按 F12 | 编辑器切回 `a.gts` 第 2 行第 14 列，对应 LSP 的 `targetSelectionRange` 为 `[1:13, 1:20)` |
| 在 GTS 按 F2 将 `Barbara` 改为 `Example`，再撤销 | 两个文件同时更新，`b.ts` 保留 `export { Example as Barbara }`，诊断为空。启用下文的批量编辑服务后可一次撤销两份修改 |

#### 正式示例的文件与协议

[工作区](../../examples/web/src/workspace.ts)把 `examples/local/test.gts` 作为 `example.gts`，同时提供其依赖 `test2.gts`、`enums.ts`、导入 `Barbara` 的 `consumer.ts` 和 provider 声明。Monaco、文件系统和 Worker 使用相同路径。`/workspace/tsconfig.json` 把 provider 和 runtime 写入顶层 `contentMappers[].options`。

- [TS 7 Worker](../../examples/web/src/ts7.worker.ts) 通过 `createLanguageServer` 加载宿主配套的 `tsc.wasm`，只注册随应用打包的 [GTS 浏览器 mapper](../../packages/content-mapper/src/browser.ts)。Worker 内通过 `createTs7Bridge` 组合原生 LSP 与 Volar 3。控制端口单独报告就绪、故障和保存事件，主通道留给 LSP。
- [客户端](../../examples/web/src/client.ts)等待 Worker 就绪再启动 `LanguageClientWrapper`。TS 7 的静态 selector 覆盖 `gaming-ts` 和 `typescript`。只关闭文档同步的动态注册，避免同一版本发送两条 `didChange`，造成重复应用增量和 TS18069。保存时通过 `server.updateFiles` 同步文件。
- [编辑器](../../examples/web/src/editor.ts)使用文件系统 overlay 和 `openEditorFunc` 实现跨文件跳转。批量编辑服务把 F2 的多文件编辑放入同一个撤销操作。默认编辑服务只撤销当前文件。
- [Vite 配置](../../examples/web/vite.config.ts)把 TS 6 SDK 和 lib 声明部署在同源的 `ts6/` 目录。默认路径不下载 WASM。TS 7 启动失败时销毁旧客户端和 Worker，用现有 model 启动本地 TS 6。WASM 原始大小 52,692,261 字节，部署时建议配置压缩、缓存和 `application/wasm`。

[Playwright 回归](../../examples/web/tests/browser.mjs)在生产页面加载完成后断网，验证属性补全、空格后弹出 `health(value: number)`、冒号后列出 `damage`、错误出现与消失、跨文件 F12、F2、一次撤销两份修改，以及每个 URI 的每个版本只同步一次。冒号和空格通过服务端声明的 LSP 触发字符工作。另测默认 TS 6 和 WASM 请求返回 503 后回退，确认回退后诊断仍能更新。断网编辑前已加载 TS 7 资源，未预缓存的 TS 6 资源仍需要网络或本地服务器。

## 后续验收

1. **映射。** [原生 CLI 测试](../../packages/content-mapper/__tests__/mapper.test.ts)已覆盖超过 4 MiB 的文件。继续验证自动导入和缺失参数，比较真实数据在 TS 6 与 TS 7 下的诊断码和原文区间。保留[现有 Volar 补丁](../../patches/@volar__typescript.patch)。
2. **项目与发布。** 验证跨包配置、新建嵌套包、watch、增量构建、项目引用和声明消费。上游发布后再替换本地依赖。
3. **编辑器。** 在已授权的 VS Code 工作区回放打开、修改、跳转、重命名、撤销和取消，核对禁用 mapper 时的表现及 Prettier。补测 Zed 和 Neovim 的客户端配置。
4. **浏览器。** 补测补全详情、自动导入、外部文件更新与删除、运行中故障和重复销毁。用完整示例比较两个 Worker 的冷启动、缓存启动、连续编辑延迟和峰值内存，再决定是否切换默认后端。
