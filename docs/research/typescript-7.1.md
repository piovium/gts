# GamingTS 适配 TypeScript 7.1 与 Volar.js 3

## 当前实现

工作区使用 TypeScript 7.1.2 和 Volar 3.0.0-alpha.1，最低支持 TypeScript 7.1。按照 Vue language-tools v4 的双服务方式，编辑器分别连接 TypeScript LS 和 GamingTS DSL LS。

| 进程 | 文档 | 职责 |
| --- | --- | --- |
| `tsc --lsp --stdio` | TS、JS、GTS | 加载 content mapper，维护项目和未保存文本，提供语义高亮、类型诊断、悬停、补全、跳转和重命名 |
| `gts-language-server --stdio` | GTS | Volar 3 提供属性名区间、`~action` CodeLens、解析诊断，以及 `:` 补全和属性空格签名提示 |

### 编辑器接入

1. 在项目安装 TypeScript 7.1+ 和 `@gi-tcg/gts-content-mapper`，参考[示例配置](../../examples/local/tsconfig.json)。只在可信工作区给 TS LS 传入 `initializationOptions.runExternalCode: true`。
2. 将 `.gts` 的语言 ID 设为 `gaming-ts`，向两端分别发送一次打开、修改、关闭通知。普通 LSP 请求和响应各走各的连接。
3. DSL LS 首次需要类型信息时发起无参数请求 `gamingTs/typescriptApiConnection`。客户端向当前 TS LS 转发 `custom/initializeAPISession`，参数为 `{}`。返回的 `pipe` 配合该 TS LS 所属 SDK 的绝对 `packageJsonPath` 交给 DSL LS。每次请求都要新建管道。

```ts
gts.onRequest("gamingTs/typescriptApiConnection", async () => {
  const { pipe } = await ts.sendRequest("custom/initializeAPISession", {});
  return { pipe, packageJsonPath };
});
```

[Node 入口](../../packages/language-server/src/node.ts)从对应 SDK 加载 `typescript/async` 和 `typescript/ast`。两端共用[查询实现](../../packages/language-server/src/typescript.ts)，复用 API 连接。每次查询取得当前快照和文件所属项目。如果 `didChange` 后项目仍标记为 `dirty`，仅对该项目请求 `ensurePrograms`。核对原文后按 `spanMap` 映射 UTF-16 偏移。冒号查询生成的成员访问，空格查询生成的调用签名。查询结束释放快照，TS 重启导致管道失效后重新申请一次，DSL LS 关闭时释放连接。

[共享 Volar 插件](../../packages/language-server/src/plugin.ts)按文档快照缓存解析结果。属性名和隐式 action 使用原文位置。已有 mapper 诊断时只显示一份解析错误。未接入 TS 的客户端可以返回 `null`，仍可使用属性名区间、CodeLens 和解析诊断。

### VS Code 和浏览器

[VS Code 扩展](../../packages/vscode/src/extension.ts)注册推断项目的 mapper，跟踪 Native Preview 的 `onLanguageServerInitialized`。收到连接请求时调用当前 SDK 的 `initializeAPIConnection()`。工作区要启用支持 content mapper 的 TypeScript 7.1+ SDK。

VS Code 和 Monaco 共用[客户端装饰](../../packages/language-client-code/src/decoration.ts)。客户端向 DSL LS 发送 `gamingTs/attributeRanges`，参数为 `{ textDocument: { uri } }`，结果为 `{ attributes: Range[], unquotedStringLiterals: Range[] }`。客户端用斜体标记属性名，按字符串颜色显示转译器标记为 `literalFromId` 的属性值。元素图标和颜色由客户端按文本匹配。三项功能默认开启，VS Code 中的开关按优先级从高到低依次为 `gamingTs.decorations.elementIcons`、`gamingTs.decorations.attributes` 和 `gamingTs.decorations.unquotedStringLiterals`。语义高亮由 TS LS 提供。

[网页示例](../../examples/web/src/client.ts)启动两个独立 Worker。TS LS 初始化后，每次收到连接请求，客户端都让 [TS Worker](../../examples/web/src/ts7.worker.ts) 调用 `server.initializeAPIConnection()`，返回 `{ pipe }`。WASM 宿主用 `api.NewLSPSession` 连接当前项目，DSL Worker 用 `connectAPI(pipe)` 获取 `typescript/async` 客户端。随机命名的 `BroadcastChannel` 承载 SDK 请求，编辑器的 LSP 消息仍走原连接。Mapper 的同步 Reactor API 有独立的会话，无法直接查询 LSP 快照。

### 本地验证

浏览器示例和语言服务的开发依赖暂时通过 `link:` 引用同级目录 `../ts-browser-content-mapper`。在该仓库运行 `pnpm install` 和 `pnpm build`，确保 JS 与 WASM 都包含 SDK 桥接，再回到 GTS 安装依赖并运行测试。

```sh
pnpm build
pnpm exec vitest --run
pnpm --filter @gi-tcg/gts-content-mapper check:example
pnpm --filter web test:browser
```

[stdio 测试](../../packages/language-server/__tests__/stdio.test.ts)启动真实的 TS 和 DSL 服务，覆盖独立运行、API 复用、TS 重启和诊断去重。TS API 会话需要本地管道权限。[双 Worker 测试](../../examples/web/__tests__/ts7.test.ts)直接发送 LSP 消息。[浏览器测试](../../examples/web/__tests__/editor.browser.test.ts)检查跨文件跳转、重命名和撤销、补全、签名、诊断、每个 Worker 的增量同步以及 WASM 加载失败时的提示。

## 投影与映射

[projectGts](../../packages/transpiler/src/index.ts)通过宽松解析、[类型生成与打印](../../packages/transpiler/src/projection/index.ts)生成一份投影。它包含 TS 文本、位置区间和 DSL 装饰信息。打印时分别记录映射用途 `usage` 和可选的 `decoration`，保留改写节点两端的诊断位置。只有逐字相同且不带装饰的连续源码区间才能合并。

[mapper](../../packages/content-mapper/src/connection.ts) 调用包内的 [toTypeScriptMappings](../../packages/content-mapper/src/typescript.ts) 生成 TS 映射。该函数按区间用途设置功能标志，并在生成代码的边界补充精确的补全位置。[投影测试](../../packages/transpiler/__tests__/projection.test.ts)覆盖空属性块、缺失参数、错误恢复和嵌套表达式的边界。[映射测试](../../packages/content-mapper/__tests__/mapper.test.ts)验证补全位置和诊断范围。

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
| `Barbara: __gts_binding_type_0` | 名字逐字映射，保证跨文件 rename 能写回。合成的类型标注映到名字末尾，仅用于诊断 |
| 必填属性 | 把 `exitVM` 的必填检查参数映到 `errorRange`，用 Atom 且 features 为 0 |
| 接收者错误、隐式 action | 将合成接收者单独映到属性名或 action，真实名称保留独立映射，避免对 `obj` 和 `obj.` 生成相互重叠的长区间 |
| 在 action 中输入 `:` 后留有空白 | 投影将冒号后到下一非空白字符前的所有光标位置映到 `__gts_fnArg.` 末尾。`toTypeScriptMappings` 为每个位置生成仅启用 Completion 的零长 Verbatim，确保空格中间和末尾都能查询成员 |
| 自动导入的补全位置 | TS 先检查光标能否精确映回原文。`health MaxHealth` 的词尾紧接生成的右括号，落在逐字区间之外。`toTypeScriptMappings` 在这类区间末尾补一个仅启用 Completion 的零宽 Verbatim |
| 自动导入的写入位置 | TS 7.1 在导入之间插入 `0;` 后仍会按模块名判断顺序。投影按 runtime、VM、runtime 的顺序生成导入，使 TS 将新导入追加到最后。仅在最后一条顶层导入后的换行处保留零宽 Verbatim，启用 CodeActions。有用户导入时保留行尾注释，否则映回文件头注释之后 |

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

使用方在 `tsconfig.json` **顶层**配置。VS Code 默认项目发现优先使用标准文件名。

```json
{
  "compilerOptions": { "strict": true, "noEmit": true },
  "contentMappers": [{ "package": "@gi-tcg/gts-content-mapper" }],
  "include": ["src/**/*.ts", "src/**/*.gts"]
}
```

仅对可信项目显式使用 `--runExternalCode`。CI 可直接调用项目的 `tsc`，无需再给 TS 7 做编译器补丁。

按 [7.1.2 随包 schema](https://github.com/microsoft/TypeScript/blob/715a8bf8d11b6ffac48be74167ea8caefa09e7a7/packages/typescript/schemas/contentmapper.schema.json) 实现四个请求。stdout 仅用于协议，日志走 stderr。

- `initialize` 协商 `utf-16`，返回诊断来源 `gts`。
- `openProject` 以 `projectHandle` 隔离选项。[Node 配置读取](../../packages/content-mapper/src/project.ts)对 tsconfig 目录树内现有的 package.json 和祖先配置建立快照，包含现有 GTS 文件到项目根之间尚不存在的 package.json 路径，返回 `configIdentity` 和 `watchedFiles`。按文件向上查找最近的 `gamingTs`，显式 options 优先。两个模块都指定时跳过扫描。浏览器只使用内联配置和默认值。
- `transform` 使用请求携带的未保存 `content`，以 `typeCheckingOnly: false` 生成编辑提示，返回 `.ts` 文本和映射。转译失败时返回原文诊断。[协议实现](../../packages/content-mapper/src/connection.ts)在 `closeProject` 释放句柄。
- 当前扫描跳过隐藏子目录、符号链接目录和 node_modules。新建目录未包含在快照中，必要时重开项目。外部包根、无 tsconfig 的推断项目未覆盖全部就近配置，优先在配置项目中显式指定 `providerImportSource` 和 `runtimeImportSource`。

## 早期协议实验与复现条件

原生测试在仓库外用 pnpm 安装 `typescript@7.1.2`。当时的临时 mapper 通过 stdio JSON-RPC 调用旧版转译接口。复制 `examples/provider/dist/{vm,runtime}.d.ts` 至测试项目，虚拟代码直接引用这两个模块。使用 `module: "preserve"`、`target: "esnext"`、`types: []`、`strict` 和 `skipLibCheck`，`include: ["src"]`。以下是原生与浏览器共用的最小用例，行列按代码块计算。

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

现在示例 provider 已导出 `CharacterHandle`、`CharacterSkillHandle` 和 `SummonHandle`。对 `tsconfig.json` 追加 `--noEmit false --declaration --emitDeclarationOnly --declarationMap --outDir <目录>` 可生成 `test.d.gts.ts`、`test2.d.gts.ts` 和对应的 map。还需用真实 provider 验证其他 handle、包 exports、消费端解析和声明体积。默认保留 `.gts` 导入。只有发布物确实按文件输出 JS 时再配置 `outputExtensions` 和 `rewriteRelativeImportExtensions`。官方文档中的 Ember 同样使用 `.gts`，同项目需用互斥的 include 范围避免冲突。现有 unplugin 继续负责运行时代码生成。
