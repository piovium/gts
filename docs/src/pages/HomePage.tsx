import {
  ArrowRight,
  BookOpen,
  Code2,
  Cpu,
  Layers,
  Package,
  Search,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import { GtsLogo } from "@/components/GtsLogo";
import { CardBuilder } from "@/components/interactive/CardBuilder";
import { LiveTranspile } from "@/components/interactive/LiveTranspile";
import { GIT_REPO, getPagesForSection, sections } from "@/lib/docs";
import { Link } from "@/lib/router";

const LEARNING_PATH = [
  {
    step: "01",
    level: "入门 · 卡牌作者",
    title: "用声明式 DSL 写第一张角色与技能",
    desc: "无需了解编译器或运行时，只需掌握 define、小写标签语法糖和 :method() 快捷调用即可编写完整角色卡。",
    to: "/docs/user-guide/character",
    cta: "从角色定义开始",
  },
  {
    step: "02",
    level: "进阶 · 事件与状态",
    title: "组合 on 事件、when 过滤与变量次数",
    desc: "通过可视化事件模拟器掌握监听作用域 listenTo、前置条件 when 以及 variable / usage 状态追踪。",
    to: "/docs/user-guide/events",
    cta: "体验事件模拟器",
  },
  {
    step: "03",
    level: "深入 · Provider 与运行时",
    title: "理解 MVVM 双阶段解析与 Meta 重写",
    desc: "学习 defineViewModel、defineSimpleViewModel 与 AR / mergeMeta，为任意游戏领域设计类型安全的 DSL。",
    to: "/docs/runtime-guide/mvvm-architecture",
    cta: "查看 MVVM 步进演示",
  },
  {
    step: "04",
    level: "底层 · 编译器与工具链",
    title: "剖析 Acorn 扩展、Volar 与双管道输出",
    desc: "探索 transpiler 如何同时产出极简 JS 与 Volar CodeMapping，以及 unplugin、gtsc 与 VS Code 扩展架构。",
    to: "/docs/internal",
    cta: "探索双管道浏览器",
  },
];

const PILLARS = [
  {
    icon: Sparkles,
    title: "声明式卡牌 DSL",
    desc: "以 define 语句、小写标签字面量糖与 :shortcut 快捷函数替代繁琐的链式模板，让角色、技能与召唤物代码一目了然。",
    accent: "text-[var(--accent)] bg-[var(--accent-soft)]",
  },
  {
    icon: Layers,
    title: "MVVM 双阶段运行时",
    desc: "通过 WeakMap 缓存共享 View 身份，以 binder / action 双趟遍历实现模块导出绑定、惰性位置参数求值与任意深度嵌套。",
    accent: "text-[var(--sys-purple)] bg-[var(--sys-purple-soft)]",
  },
  {
    icon: Cpu,
    title: "Volar 完整静态类型",
    desc: "支持 Meta 类型重写与 mergeMeta 回传、required 属性校验、空格签名提示、元素色彩与图标装饰以及 gtsc 全量类型检查。",
    accent: "text-[var(--sys-teal)] bg-[var(--sys-teal-soft)]",
  },
  {
    icon: Package,
    title: "全平台零锁定工具链",
    desc: "内置 Vite、esbuild、Rollup、Rolldown、Webpack、Rspack、Bun 与 Node Unloader 插件，外加 Prettier .gts 格式化支持。",
    accent: "text-[var(--sys-green)] bg-[var(--sys-green-soft)]",
  },
];

function SectionCardIcon({ id }: { id: string }) {
  if (id === "runtime-guide") return <Layers className="h-5 w-5" />;
  if (id === "internal") return <Cpu className="h-5 w-5" />;
  return <BookOpen className="h-5 w-5" />;
}

export function HomePage({ onOpenSearch }: { onOpenSearch: () => void }) {
  const [heroMode, setHeroMode] = useState<"builder" | "compiler">("builder");

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[var(--separator)] bg-gradient-to-b from-[var(--bg-grouped)]/70 to-[var(--bg-canvas)] pt-14 pb-16 sm:pt-20 sm:pb-20">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="mx-auto max-w-[760px] text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--separator)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--label-secondary)] shadow-xs">
              <GtsLogo className="h-4 w-4" />
              <span>GamingTS Toolchain · v0.8.0</span>
              <span className="h-1 w-1 rounded-full bg-[var(--label-tertiary)]" />
              <span className="text-[var(--accent)]">纯静态交互文档</span>
            </div>

            <h1 className="text-4xl font-bold tracking-[-0.03em] text-[var(--label-primary)] sm:text-6xl">
              Gaming<span className="text-[var(--accent)]">TS</span>
            </h1>

            <p className="mt-4 text-[17px] leading-relaxed text-[var(--label-secondary)] sm:text-[20px]">
              为七圣召唤（Genius Invokation TCG）打造的声明式 TypeScript DSL
              与完整工具链——从直觉卡片构建到 Volar 类型引擎，由浅入深交互掌握。
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/docs/user-guide"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-6 text-[15px] font-medium text-white shadow-sm transition-colors hover:bg-[var(--accent-hover)]"
              >
                <span>开始阅读文档</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to="/playground"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--separator-strong)] bg-[var(--bg-elevated)] px-6 text-[15px] font-medium text-[var(--label-primary)] transition-colors hover:bg-[var(--fill-tertiary)]"
              >
                <Code2 className="h-4 w-4 text-[var(--accent)]" />
                <span>交互式 Playground</span>
              </Link>

              <button
                type="button"
                onClick={onOpenSearch}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--fill-tertiary)] px-5 text-[14px] font-medium text-[var(--label-secondary)] transition-colors hover:text-[var(--label-primary)]"
              >
                <Search className="h-4 w-4" />
                <span>Spotlight 搜索</span>
                <kbd className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--label-tertiary)]">
                  ⌘K
                </kbd>
              </button>
            </div>
          </div>

          {/* Apple Segmented Hero Showcase Switch */}
          <div className="mt-10 flex justify-center">
            <div className="inline-flex rounded-full border border-[var(--separator)] bg-[var(--fill-tertiary)] p-1">
              <button
                type="button"
                onClick={() => setHeroMode("builder")}
                className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition-all ${
                  heroMode === "builder"
                    ? "bg-[var(--bg-elevated)] text-[var(--label-primary)] shadow-xs"
                    : "text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                }`}
              >
                可视化卡片构建器
              </button>
              <button
                type="button"
                onClick={() => setHeroMode("compiler")}
                className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition-all ${
                  heroMode === "compiler"
                    ? "bg-[var(--bg-elevated)] text-[var(--label-primary)] shadow-xs"
                    : "text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                }`}
              >
                实时编译器沙盒
              </button>
            </div>
          </div>

          <div className="mt-2">
            {heroMode === "builder" ? (
              <CardBuilder title="直观体验：调节左侧参数，右侧实时解剖 .gts 语法与 JS 产物" />
            ) : (
              <LiveTranspile
                preset="barbara"
                title="浏览器实时编译演示（运行真实 @gi-tcg/gts-transpiler）"
                showPresets
                height={300}
              />
            )}
          </div>
        </div>
      </section>

      {/* Progressive Learning Path: 由浅入深 */}
      <section className="border-b border-[var(--separator)] py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="mb-8 max-w-[680px]">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)] sm:text-3xl">
              由浅入深 · 4 步掌握 GamingTS
            </h2>
            <p className="mt-1.5 text-[15px] text-[var(--label-secondary)]">
              每一层都配备可交互可视化组件，边动手调试边理解背后的设计原理。
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {LEARNING_PATH.map((item) => (
              <Link
                key={item.step}
                to={item.to}
                className="group flex flex-col justify-between rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[12px] font-bold text-[var(--accent)]">
                      STEP {item.step}
                    </span>
                    <span className="rounded-full bg-[var(--fill-tertiary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--label-secondary)]">
                      {item.level}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[16.5px] font-semibold leading-snug text-[var(--label-primary)] group-hover:text-[var(--accent)]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--label-secondary)]">
                    {item.desc}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-1 text-[13px] font-medium text-[var(--accent)]">
                  <span>{item.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Three Documentation Guides */}
      <section className="py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)] sm:text-3xl">
                按角色浏览完整手册
              </h2>
              <p className="mt-1.5 text-[15px] text-[var(--label-secondary)]">
                无论你是卡牌数据作者、领域 Provider 开发者还是编译器贡献者，都能快速定位所需内容。
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {sections.map((section) => {
              const sectionPages = getPagesForSection(section.id);
              const target = sectionPages[0]?.url ?? `/docs/${section.id}`;
              return (
                <Link
                  key={section.id}
                  to={target}
                  className="group flex flex-col justify-between rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] p-6 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                        <SectionCardIcon id={section.id} />
                      </span>
                      <span className="rounded-full bg-[var(--fill-tertiary)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--label-secondary)]">
                        {sectionPages.length} 篇文档
                      </span>
                    </div>

                    <h3 className="mt-4 text-[19px] font-semibold tracking-tight text-[var(--label-primary)] group-hover:text-[var(--accent)]">
                      {section.title}
                    </h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-[var(--label-secondary)]">
                      {section.description}
                    </p>

                    <ul className="mt-4 space-y-1.5 border-t border-[var(--separator)] pt-4">
                      {sectionPages.slice(1, 5).map((p) => (
                        <li
                          key={p.id}
                          className="flex items-center gap-2 text-[13px] text-[var(--label-secondary)]"
                        >
                          <span className="h-1 w-1 rounded-full bg-[var(--label-tertiary)]" />
                          <span className="truncate">{p.title}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--accent)]">
                    <span>进入{section.title}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Four Architecture Pillars */}
      <section className="border-t border-[var(--separator)] bg-[var(--bg-grouped)]/60 py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="mb-8 max-w-[640px]">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)] sm:text-3xl">
              从语法到 IDE 的全栈工程体验
            </h2>
            <p className="mt-1.5 text-[15px] text-[var(--label-secondary)]">
              每个组件都围绕可维护性、类型安全性与纯前端兼容性设计。
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-card)]"
                >
                  <span
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${item.accent}`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="mt-3.5 text-[16px] font-semibold text-[var(--label-primary)]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--label-secondary)]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Minimal Apple-style Footer */}
      <footer className="border-t border-[var(--separator)] bg-[var(--bg-canvas)] py-8">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 text-[13px] text-[var(--label-secondary)] sm:px-6">
          <div className="flex items-center gap-2">
            <GtsLogo className="h-4 w-4" />
            <span>GamingTS · Piovium Labs · Apache-2.0 License</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/playground" className="hover:text-[var(--accent)]">
              Playground
            </Link>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[var(--accent)]"
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>llms.txt</span>
            </a>
            <a
              href="/llms-full.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--accent)]"
            >
              llms-full.txt
            </a>
            <a
              href={`https://github.com/${GIT_REPO.user}/${GIT_REPO.repo}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--accent)]"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
