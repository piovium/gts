import {
  Activity,
  CheckCircle2,
  Play,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { useState } from "react";

type ScenarioId = "frozen" | "raiden" | "sacrificial";

interface SimEvent {
  id: string;
  label: string;
  eventName: string;
  scope: "self" | "ally" | "opp";
  detail: string;
  payload: Record<string, unknown>;
}

interface TraceStage {
  name: string;
  passed: boolean;
  reason: string;
}

interface SimState {
  active: boolean;
  disposed: boolean;
  chakra: number;
  usageLeft: number;
  lastEffect: string;
  stages: TraceStage[];
  logs: string[];
}

const SCENARIOS: {
  id: ScenarioId;
  title: string;
  subtitle: string;
  code: string;
  events: SimEvent[];
}[] = [
  {
    id: "frozen",
    title: "冻结封印 (FrostSeal)",
    subtitle: "on increaseDamaged + when 过滤 + :dispose()",
    code: `define status {
  id 106 as FrostSeal;
  oneDuration;
  tags disableSkill;
  on increaseDamaged {
    when :(
      ([DamageType.Pyro, DamageType.Physical] as DamageType[]).includes(:e.type)
    );
    :e.increaseDamage(2);
    :dispose();
  };
};`,
    events: [
      {
        id: "hydro-hit",
        label: "受到水元素伤害",
        eventName: "increaseDamaged",
        scope: "self",
        detail: "e.type = DamageType.Hydro",
        payload: { damageType: "hydro" },
      },
      {
        id: "pyro-hit",
        label: "受到火元素伤害",
        eventName: "increaseDamaged",
        scope: "self",
        detail: "e.type = DamageType.Pyro",
        payload: { damageType: "pyro" },
      },
      {
        id: "phys-hit",
        label: "受到物理伤害",
        eventName: "increaseDamaged",
        scope: "self",
        detail: "e.type = DamageType.Physical",
        payload: { damageType: "physical" },
      },
    ],
  },
  {
    id: "raiden",
    title: "蓄势印记 (ResolveMark)",
    subtitle: "listenTo samePlayer + :variables.resolve += 1",
    code: `define status {
  id 114012 as ResolveMark;
  variable resolve, 0 { range 3; };
  on useSkill {
    when :( :e.isSkillType("burst") && :e.skill.caller.id !== :self.master.id );
    listenTo samePlayer;
    :variables.resolve += 1;
  };
  on increaseSkillDamage {
    when :( :e.via.definition.id === ThunderBurst );
    const currentVal = :variables.resolve;
    :e.increaseDamage(currentVal);
    :variables.resolve = 0;
  };
};`,
    events: [
      {
        id: "ally-burst",
        label: "队友释放元素爆发",
        eventName: "useSkill",
        scope: "ally",
        detail: "skillType = burst, caller !== master",
        payload: { skillType: "burst", isSelf: false },
      },
      {
        id: "self-burst",
        label: "StormWarden 释放元素爆发",
        eventName: "increaseSkillDamage",
        scope: "self",
        detail: "via === ThunderBurst",
        payload: { isMusou: true },
      },
      {
        id: "opp-burst",
        label: "对方释放元素爆发",
        eventName: "useSkill",
        scope: "opp",
        detail: "owner = opponent",
        payload: { skillType: "burst", isSelf: false },
      },
    ],
  },
  {
    id: "sacrificial",
    title: "晨曦长剑 (DawnBlade)",
    subtitle: "weapon sword { ... } + usage perRound, 1",
    code: `define card {
  id 311502 as DawnBlade;
  since "v1.0.0";
  cost DiceType.Aligned, 3;
  weapon sword {
    on increaseSkillDamage {
      :e.increaseDamage(1);
    };
    on useSkill {
      when :( :e.isSkillType("elemental") );
      usage perRound, 1;
      :generateDice(:self.master.element(), 1);
    };
  };
};`,
    events: [
      {
        id: "use-normal",
        label: "使用普通攻击",
        eventName: "useSkill",
        scope: "self",
        detail: "skillType = normal",
        payload: { skillType: "normal" },
      },
      {
        id: "use-elem",
        label: "使用元素战技",
        eventName: "useSkill",
        scope: "self",
        detail: "skillType = elemental",
        payload: { skillType: "elemental" },
      },
      {
        id: "end-phase",
        label: "进入下回合 (刷新每回合次数)",
        eventName: "roundReset",
        scope: "self",
        detail: "重置 perRound 次数",
        payload: {},
      },
    ],
  },
];

function initialState(scenario: ScenarioId): SimState {
  return {
    active: true,
    disposed: false,
    chakra: 0,
    usageLeft: scenario === "sacrificial" ? 1 : 0,
    lastEffect: "等待触发事件…",
    stages: [],
    logs: [],
  };
}

export function EventSimulator({
  title = "交互式事件总线与 when 过滤器模拟器",
}: {
  title?: string;
}) {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("frozen");
  const [state, setState] = useState<SimState>(() => initialState("frozen"));

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];

  const switchScenario = (id: ScenarioId) => {
    setScenarioId(id);
    setState(initialState(id));
  };

  const dispatchEvent = (ev: SimEvent) => {
    setState((prev) => {
      if (scenarioId === "sacrificial" && ev.eventName === "roundReset") {
        return {
          ...prev,
          usageLeft: 1,
          lastEffect: "回合重置：usage perRound 恢复为 1",
          stages: [
            { name: "1. 回合刷新", passed: true, reason: "重置每回合次数限制" },
          ],
          logs: [`[回合切换] 晨曦长剑可用次数重置为 1`, ...prev.logs].slice(0, 6),
        };
      }

      if (prev.disposed) {
        return {
          ...prev,
          lastEffect: "实体已被 :dispose() 销毁，不再响应任何事件",
          stages: [
            {
              name: "1. 实体存活检查",
              passed: false,
              reason: "该状态已从场上移除，请点击重置恢复",
            },
          ],
        };
      }

      if (scenarioId === "frozen") {
        const dmgType = String(ev.payload.damageType);
        const whenOk = dmgType === "pyro" || dmgType === "physical";
        const stages: TraceStage[] = [
          {
            name: "1. 事件匹配",
            passed: ev.eventName === "increaseDamaged",
            reason: "命中 on increaseDamaged",
          },
          {
            name: "2. listenTo 作用域",
            passed: true,
            reason: "默认 sameArea（所附属角色受伤）",
          },
          {
            name: "3. when :( ... )",
            passed: whenOk,
            reason: whenOk
              ? `[Pyro, Physical].includes("${dmgType}") === true`
              : `[Pyro, Physical].includes("${dmgType}") === false`,
          },
          {
            name: "4. 快捷动作执行",
            passed: whenOk,
            reason: whenOk
              ? "执行 :e.increaseDamage(2) 并调用 :dispose()"
              : "条件未通过，跳过动作体",
          },
        ];

        const log = whenOk
          ? `[${ev.label}] 触发破冰！伤害 +2，状态销毁`
          : `[${ev.label}] when 返回 false，未触发`;

        return {
          ...prev,
          active: !whenOk,
          disposed: whenOk,
          lastEffect: whenOk ? "伤害 +2，状态已销毁" : "条件不满足，状态保留",
          stages,
          logs: [log, ...prev.logs].slice(0, 6),
        };
      }

      if (scenarioId === "raiden") {
        if (ev.eventName === "useSkill") {
          const scopeOk = ev.scope === "ally" || ev.scope === "self";
          const whenOk =
            ev.payload.skillType === "burst" && ev.payload.isSelf === false;
          const nextChakra = scopeOk && whenOk ? Math.min(3, prev.chakra + 1) : prev.chakra;
          const gained = scopeOk && whenOk;
          const stages: TraceStage[] = [
            { name: "1. 事件匹配", passed: true, reason: "命中 on useSkill" },
            {
              name: "2. listenTo samePlayer",
              passed: scopeOk,
              reason: scopeOk
                ? "己方角色事件，允许监听"
                : "对方事件被 listenTo samePlayer 拦截",
            },
            {
              name: "3. when :( ... )",
              passed: scopeOk && whenOk,
              reason: !scopeOk
                ? "作用域未通过"
                : "isSkillType('burst') && caller !== master === true",
            },
            {
              name: "4. 快捷动作执行",
              passed: gained,
              reason: gained
                ? `:variables.resolve += 1（range 3 约束 → ${nextChakra}）`
                : "跳过执行",
            },
          ];
          return {
            ...prev,
            chakra: nextChakra,
            lastEffect: gained
              ? `印记层数 +1（当前 ${nextChakra}/3）`
              : "未增加层数",
            stages,
            logs: [
              `[${ev.label}] ${gained ? `resolve = ${nextChakra}` : "被过滤"}`,
              ...prev.logs,
            ].slice(0, 6),
          };
        }

        // increaseSkillDamage
        const bonus = prev.chakra;
        const hasChakra = bonus > 0;
        const stages: TraceStage[] = [
          {
            name: "1. 事件匹配",
            passed: true,
            reason: "命中 on increaseSkillDamage",
          },
          { name: "2. listenTo 作用域", passed: true, reason: "己方技能伤害" },
          {
            name: "3. when :( ... )",
            passed: true,
            reason: "via.definition.id === ThunderBurst",
          },
          {
            name: "4. 快捷动作执行",
            passed: true,
            reason: hasChakra
              ? `:e.increaseDamage(${bonus}); :variables.resolve = 0;`
              : "currentVal === 0，本次无额外增伤",
          },
        ];
        return {
          ...prev,
          chakra: 0,
          lastEffect: hasChakra
            ? `消耗 ${bonus} 层印记，元素爆发伤害 +${bonus}`
            : "当前层数为 0，无额外增伤",
          stages,
          logs: [
            `[${ev.label}] ${hasChakra ? `增伤 +${bonus} 并清零` : "层数为 0"}`,
            ...prev.logs,
          ].slice(0, 6),
        };
      }

      // sacrificial
      const whenOk = ev.payload.skillType === "elemental";
      const usageOk = whenOk && prev.usageLeft > 0;
      const nextUsage = usageOk ? prev.usageLeft - 1 : prev.usageLeft;
      const stages: TraceStage[] = [
        { name: "1. 事件匹配", passed: true, reason: "命中 on useSkill" },
        { name: "2. when :( ... )", passed: whenOk, reason: whenOk ? "isSkillType('elemental') === true" : "非元素战技，跳过" },
        {
          name: "3. usage perRound, 1",
          passed: usageOk,
          reason: !whenOk
            ? "前置条件未满足，不消耗次数"
            : prev.usageLeft > 0
              ? `剩余次数 1 → 0`
              : "本回合次数已耗尽 (0/1)",
        },
        {
          name: "4. 快捷动作执行",
          passed: usageOk,
          reason: usageOk
            ? ":generateDice(:self.master.element(), 1)"
            : "未获得元素骰",
        },
      ];
      return {
        ...prev,
        usageLeft: nextUsage,
        lastEffect: usageOk ? "生成 1 个当前角色对应元素骰" : "未触发武器效果",
        stages,
        logs: [
          `[${ev.label}] ${usageOk ? "获得 1 枚元素骰" : "未触发"}`,
          ...prev.logs,
        ].slice(0, 6),
      };
    });
  };

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-[13.5px] font-semibold">{title}</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => switchScenario(s.id)}
              className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                s.id === scenarioId
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--fill-tertiary)] text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[var(--separator)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Left: Entity Source & Trigger Buttons */}
        <div className="space-y-4 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[14px] font-semibold">{scenario.title}</div>
              <div className="text-[12px] text-[var(--label-secondary)]">
                {scenario.subtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setState(initialState(scenarioId))}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--separator)] bg-[var(--bg-grouped)] px-2.5 py-1 text-[12px] text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>重置状态</span>
            </button>
          </div>

          <pre className="m-0 overflow-x-auto rounded-xl border border-[var(--separator)] bg-[var(--code-bg)] p-3 font-mono text-[12px] leading-relaxed">
            {scenario.code}
          </pre>

          <div>
            <div className="mb-2 text-[11.5px] font-semibold text-[var(--label-tertiary)] uppercase">
              点击发送对局模拟事件
            </div>
            <div className="flex flex-wrap gap-2">
              {scenario.events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => dispatchEvent(ev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-2 text-left text-[12.5px] font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  <Play className="h-3 w-3 text-[var(--accent)] fill-current" />
                  <span>{ev.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Pipeline Trace & State */}
        <div className="space-y-4 bg-[var(--bg-grouped)]/50 p-4">
          {/* Live Entity Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--separator)] bg-[var(--bg-elevated)] p-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                  state.disposed
                    ? "bg-[var(--sys-red-soft)] text-[var(--sys-red)]"
                    : "bg-[var(--sys-green-soft)] text-[var(--sys-green)]"
                }`}
              >
                {state.disposed ? "已销毁 (Disposed)" : "生效中 (Active)"}
              </span>
              {scenarioId === "raiden" && (
                <span className="rounded-full bg-[var(--sys-purple-soft)] px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-[var(--sys-purple)]">
                  resolve: {state.chakra} / 3
                </span>
              )}
              {scenarioId === "sacrificial" && (
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-[var(--accent)]">
                  usage: {state.usageLeft} / 1
                </span>
              )}
            </div>
            <span className="text-[12.5px] font-medium text-[var(--label-primary)]">
              {state.lastEffect}
            </span>
          </div>

          {/* 4-Stage Pipeline Cards */}
          {state.stages.length > 0 ? (
            <div className="space-y-2">
              {state.stages.map((st) => (
                <div
                  key={st.name}
                  className="flex items-start gap-2.5 rounded-xl border border-[var(--separator)] bg-[var(--bg-elevated)] p-2.5"
                >
                  {st.passed ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sys-green)]" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sys-orange)]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-[var(--label-primary)]">
                      {st.name}
                    </div>
                    <div className="font-mono text-[11.5px] text-[var(--label-secondary)]">
                      {st.reason}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--separator-strong)] p-6 text-center text-[13px] text-[var(--label-tertiary)]">
              点击左侧任意模拟事件，实时观察事件过滤器与作用域执行路径
            </div>
          )}

          {/* Recent Logs */}
          {state.logs.length > 0 && (
            <div className="rounded-xl border border-[var(--separator)] bg-[var(--code-bg)] p-3">
              <div className="mb-1.5 text-[11px] font-semibold text-[var(--label-tertiary)] uppercase">
                触发日志
              </div>
              <ul className="space-y-1 font-mono text-[11.5px] text-[var(--label-secondary)]">
                {state.logs.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
