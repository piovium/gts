import { ChevronLeft, ChevronRight, Layers, RotateCcw } from "lucide-react";
import { useState } from "react";

type Phase = "binder" | "action";

interface StepState {
  attrName: string;
  codeLine: string;
  description: string;
  modelState: Record<string, unknown>;
  bindings: unknown[];
  metaType: string;
}

const BINDER_STEPS: StepState[] = [
  {
    attrName: "RootVM.character",
    codeLine: "define character { ... }",
    description:
      "createBinding 启动 { phase: 'binder', bindingContext }，从 WeakMap 获取 root View 并调用 CharacterVM.parse(named)。",
    modelState: {
      id: 0,
      tags: [],
      health: 0,
      energy: 0,
    },
    bindings: [],
    metaType: "{ varNames: never }",
  },
  {
    attrName: "CharacterVM.id (binder)",
    codeLine: "id 1201 as Barbara;",
    description:
      "检测到节点带有 binding: 'public'，调用 id 的 binder 函数 (_, [1201]) => 1201，并将返回值收集进 BindingContext。",
    modelState: {
      id: 0,
      tags: [],
      health: 0,
      energy: 0,
    },
    bindings: [1201],
    metaType: "{ varNames: never }",
  },
  {
    attrName: "CharacterVM.tags",
    codeLine: "tags hydro, catalyst, mondstadt;",
    description:
      "simpleAttribute 未注册 binder，在 binder 阶段被安全跳过（no-op），不触发副作用。",
    modelState: {
      id: 0,
      tags: [],
      health: 0,
      energy: 0,
    },
    bindings: [1201],
    metaType: "{ varNames: never }",
  },
  {
    attrName: "CharacterVM.health / energy",
    codeLine: "health 10; energy 3;",
    description:
      "无 as 导出标记，继续跳过直至遍历完成；createBinding 返回 [1201]，完成 export const Barbara = 1201。",
    modelState: {
      id: 0,
      tags: [],
      health: 0,
      energy: 0,
    },
    bindings: [1201],
    metaType: "{ varNames: never }",
  },
];

const ACTION_STEPS: StepState[] = [
  {
    attrName: "RootVM.character",
    codeLine: "define character { ... }",
    description:
      "createDefine 启动 { phase: 'action' }，通过 WeakMap 复用同一 View 实例，构造全新的 CharacterBuilder 实例（可通过 getCurrentView() 访问）。",
    modelState: {
      id: 0,
      tags: [],
      health: 0,
      energy: 0,
    },
    bindings: [1201],
    metaType: "{ varNames: never }",
  },
  {
    attrName: "CharacterVM.id (action)",
    codeLine: "id 1201 as Barbara;",
    description:
      "执行 id 的 action：(model, [1201]) => { model.id = 1201 }，写入 Model 实例字段。",
    modelState: {
      id: 1201,
      tags: [],
      health: 0,
      energy: 0,
    },
    bindings: [1201],
    metaType: "{ varNames: never }",
  },
  {
    attrName: "CharacterVM.tags (action)",
    codeLine: "tags hydro, catalyst, mondstadt;",
    description:
      "positionals() 惰性求值出 ['hydro', 'catalyst', 'mondstadt']，调用 simpleAttribute 并绑定 this = model。",
    modelState: {
      id: 1201,
      tags: ["hydro", "catalyst", "mondstadt"],
      health: 0,
      energy: 0,
    },
    bindings: [1201],
    metaType: "{ varNames: never }",
  },
  {
    attrName: "CharacterVM.health / energy",
    codeLine: "health 10; energy 3;",
    description:
      "全部属性处理完成，RootVM 的 character action 收到完整 CharacterBuilder 并注册进游戏卡池 Registry。",
    modelState: {
      id: 1201,
      tags: ["hydro", "catalyst", "mondstadt"],
      health: 10,
      energy: 3,
    },
    bindings: [1201],
    metaType: "{ varNames: never }",
  },
];

export function MvvmFlow({
  title = "MVVM 双阶段执行与 View 复用单步演示",
}: {
  title?: string;
}) {
  const [phase, setPhase] = useState<Phase>("binder");
  const [stepIdx, setStepIdx] = useState(0);

  const steps = phase === "binder" ? BINDER_STEPS : ACTION_STEPS;
  const current = steps[stepIdx] ?? steps[0];

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-[13.5px] font-semibold">{title}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-[var(--fill-tertiary)] p-0.5">
            <button
              type="button"
              onClick={() => {
                setPhase("binder");
                setStepIdx(0);
              }}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                phase === "binder"
                  ? "bg-[var(--bg-elevated)] text-[var(--label-primary)] shadow-xs"
                  : "text-[var(--label-secondary)]"
              }`}
            >
              1. createBinding (Binder 趟)
            </button>
            <button
              type="button"
              onClick={() => {
                setPhase("action");
                setStepIdx(0);
              }}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                phase === "action"
                  ? "bg-[var(--bg-elevated)] text-[var(--label-primary)] shadow-xs"
                  : "text-[var(--label-secondary)]"
              }`}
            >
              2. createDefine (Action 趟)
            </button>
          </div>
        </div>
      </div>

      <div className="p-4">
        {/* Step Progress Bar */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {steps.map((s, idx) => {
            const active = idx === stepIdx;
            const passed = idx < stepIdx;
            return (
              <button
                key={s.attrName}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`rounded-xl border px-3 py-2 text-left transition-all ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : passed
                      ? "border-[var(--separator)] bg-[var(--bg-grouped)] opacity-85"
                      : "border-[var(--separator)] bg-[var(--bg-canvas)] opacity-65 hover:opacity-100"
                }`}
              >
                <div className="text-[11px] font-semibold text-[var(--label-tertiary)]">
                  Step {idx + 1}
                </div>
                <div className="truncate text-[12.5px] font-medium text-[var(--label-primary)]">
                  {s.attrName}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Step Inspector */}
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] p-3.5">
            <div className="text-[11px] font-semibold tracking-wider text-[var(--label-tertiary)] uppercase">
              当前执行节点
            </div>
            <pre className="mt-2 rounded-lg bg-[var(--code-bg)] px-2.5 py-2 font-mono text-[12px] text-[var(--accent)]">
              {current.codeLine}
            </pre>
            <p className="mt-2.5 text-[13px] leading-relaxed text-[var(--label-secondary)]">
              {current.description}
            </p>
            <div className="mt-3 flex items-center gap-2 text-[11.5px] text-[var(--label-tertiary)]">
              <span className="rounded bg-[var(--fill-tertiary)] px-2 py-0.5 font-mono">
                View Identity: WeakMap#root
              </span>
              <span className="rounded bg-[var(--fill-tertiary)] px-2 py-0.5 font-mono">
                phase: "{phase}"
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--separator)] bg-[var(--code-bg)] p-3.5">
            <div className="text-[11px] font-semibold tracking-wider text-[var(--label-tertiary)] uppercase">
              Model 实例状态 (CharacterBuilder)
            </div>
            <pre className="mt-2 m-0 overflow-auto font-mono text-[12px] leading-relaxed text-[var(--label-primary)]">
              {JSON.stringify(current.modelState, null, 2)}
            </pre>
          </div>

          <div className="flex flex-col gap-3">
            <div className="rounded-xl border border-[var(--separator)] bg-[var(--code-bg)] p-3.5">
              <div className="text-[11px] font-semibold tracking-wider text-[var(--label-tertiary)] uppercase">
                BindingContext 导出队列
              </div>
              <pre className="mt-2 m-0 font-mono text-[12px] text-[var(--sys-green)]">
                {JSON.stringify(current.bindings)}
              </pre>
            </div>
            <div className="rounded-xl border border-[var(--separator)] bg-[var(--code-bg)] p-3.5">
              <div className="text-[11px] font-semibold tracking-wider text-[var(--label-tertiary)] uppercase">
                编译期 Meta 类型 (Volar)
              </div>
              <pre className="mt-2 m-0 font-mono text-[12px] text-[var(--sys-purple)]">
                {current.metaType}
              </pre>
            </div>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setPhase("binder");
              setStepIdx(0);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>重置演示</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIdx === 0 && phase === "binder"}
              onClick={() => {
                if (stepIdx > 0) {
                  setStepIdx((s) => s - 1);
                } else if (phase === "action") {
                  setPhase("binder");
                  setStepIdx(BINDER_STEPS.length - 1);
                }
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--separator)] px-3 py-1.5 text-[12.5px] font-medium disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>上一步</span>
            </button>

            <button
              type="button"
              disabled={stepIdx === steps.length - 1 && phase === "action"}
              onClick={() => {
                if (stepIdx < steps.length - 1) {
                  setStepIdx((s) => s + 1);
                } else if (phase === "binder") {
                  setPhase("action");
                  setStepIdx(0);
                }
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[12.5px] font-medium text-white disabled:opacity-40"
            >
              <span>
                {stepIdx === steps.length - 1 && phase === "binder"
                  ? "进入 Action 趟"
                  : "下一步"}
              </span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
