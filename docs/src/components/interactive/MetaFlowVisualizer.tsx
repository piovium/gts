import { ArrowDown, CheckCircle2, GitMerge, XCircle } from "lucide-react";
import { useMemo, useState } from "react";

export function MetaFlowVisualizer({
  title = "编译期 Meta 类型演化与 mergeMeta 交互式追踪",
}: {
  title?: string;
}) {
  const [hasChakra, setHasChakra] = useState(true);
  const [hasUsageBlock, setHasUsageBlock] = useState(true);
  const [usageName, setUsageName] = useState("custom_usage");
  const [hasOnBlockVar, setHasOnBlockVar] = useState(true);
  const [probeVar, setProbeVar] = useState("custom_usage");

  const cleanUsageName =
    usageName.replace(/[^A-Za-z0-9_]/g, "") || "usage";

  const steps = useMemo(() => {
    const vars: string[] = [];
    const list: {
      label: string;
      mechanism: string;
      metaType: string;
      active: boolean;
    }[] = [
      {
        label: "进入 define summon { ... }",
        mechanism: "EntityViewModel 初始 Meta",
        metaType: "{ variables: never }",
        active: true,
      },
    ];

    if (hasChakra) {
      vars.push("resolve");
      list.push({
        label: "variable resolve, 0 { range 3; };",
        mechanism: 'AR.WithRewriteMeta<{ variables: Meta["variables"] | "resolve" }>',
        metaType: `{ variables: ${vars.map((v) => `"${v}"`).join(" | ")} }`,
        active: true,
      });
    }

    if (hasUsageBlock) {
      if (!vars.includes(cleanUsageName)) vars.push(cleanUsageName);
      list.push({
        label: `usage 2 { name ${cleanUsageName}; };`,
        mechanism: `UsageVM 内部重写 { name: "${cleanUsageName}" } → mergeMeta 回传父块`,
        metaType: `{ variables: ${vars.map((v) => `"${v}"`).join(" | ")} }`,
        active: true,
      });
    }

    if (hasOnBlockVar) {
      if (!vars.includes("bar")) vars.push("bar");
      list.push({
        label: "on endPhase { variable bar, 0; ... }",
        mechanism: "TriggeredSkillViewModel 子块新增 bar → mergeMeta 合并回 EntityViewModel",
        metaType: `{ variables: ${vars.map((v) => `"${v}"`).join(" | ")} }`,
        active: true,
      });
    }

    return { vars, list };
  }, [hasChakra, hasUsageBlock, cleanUsageName, hasOnBlockVar]);

  const isProbeValid = steps.vars.includes(probeVar);
  const unionDisplay =
    steps.vars.length === 0
      ? "never"
      : steps.vars.map((v) => `"${v}"`).join(" | ");

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-3">
        <div className="flex items-center gap-2">
          <GitMerge className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-[13.5px] font-semibold">{title}</span>
        </div>
        <span className="font-mono text-[11.5px] text-[var(--sys-purple)]">
          当前 variables = {unionDisplay}
        </span>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[var(--separator)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Left: Toggleable GTS Statements & Live Type-Check Probe */}
        <div className="space-y-4 p-4">
          <div>
            <div className="mb-2 text-[11.5px] font-semibold text-[var(--label-tertiary)] uppercase">
              开关声明，观察 Meta 类型演变
            </div>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={hasChakra}
                    onChange={(e) => setHasChakra(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <code className="font-mono text-[12.5px]">
                    variable resolve, 0 &#123; range 3; &#125;;
                  </code>
                </div>
                <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent)]">
                  WithRewriteMeta
                </span>
              </label>

              <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={hasUsageBlock}
                      onChange={(e) => setHasUsageBlock(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <code className="font-mono text-[12.5px]">
                      usage 2 &#123; name ... &#125;;
                    </code>
                  </label>
                  <span className="rounded bg-[var(--sys-purple-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--sys-purple)]">
                    mergeMeta
                  </span>
                </div>
                {hasUsageBlock && (
                  <div className="mt-2 flex items-center gap-2 pl-6">
                    <span className="text-[11.5px] text-[var(--label-secondary)]">
                      自定义 name:
                    </span>
                    <input
                      type="text"
                      value={usageName}
                      onChange={(e) => setUsageName(e.target.value)}
                      className="w-40 rounded-lg border border-[var(--separator)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-[12px] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={hasOnBlockVar}
                    onChange={(e) => setHasOnBlockVar(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <code className="font-mono text-[12.5px]">
                    on endPhase &#123; variable bar, 0; &#125;
                  </code>
                </div>
                <span className="rounded bg-[var(--sys-purple-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--sys-purple)]">
                  mergeMeta
                </span>
              </label>
            </div>
          </div>

          {/* Interactive Type Check Tester */}
          <div className="rounded-xl border border-[var(--separator)] bg-[var(--code-bg)] p-3.5">
            <div className="mb-2 text-[11.5px] font-semibold text-[var(--label-secondary)]">
              TypeScript 实时校验器：测试 <code className="font-mono">:variables.&lt;name&gt;</code>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[13px] text-[var(--accent)]">
                :variables.
              </span>
              <input
                type="text"
                value={probeVar}
                onChange={(e) => setProbeVar(e.target.value)}
                aria-label="测试变量名"
                className="w-36 rounded-lg border border-[var(--separator-strong)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-[12.5px] focus:border-[var(--accent)] focus:outline-none"
              />
              <span className="font-mono text-[13px] text-[var(--accent)]">
                += 1;
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {["resolve", cleanUsageName, "bar", "typo_var"].map((cand) => (
                <button
                  key={cand}
                  type="button"
                  onClick={() => setProbeVar(cand)}
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                    probeVar === cand
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--fill-tertiary)] text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                  }`}
                >
                  {cand}
                </button>
              ))}
            </div>

            <div
              className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-[12px] ${
                isProbeValid
                  ? "bg-[var(--sys-green-soft)] text-[var(--sys-green)]"
                  : "bg-[var(--sys-red-soft)] text-[var(--sys-red)]"
              }`}
            >
              {isProbeValid ? (
                <>
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    ✓ 类型检查通过：<code className="font-mono">variables.{probeVar}</code>{" "}
                    存在于 <code className="font-mono">Record&lt;{unionDisplay}, number&gt;</code>
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    ✗ TS2339 属性不存在：类型{" "}
                    <code className="font-mono">Record&lt;{unionDisplay}, number&gt;</code>{" "}
                    上不存在属性 <code className="font-mono">&quot;{probeVar}&quot;</code>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Type Evolution Chain */}
        <div className="bg-[var(--bg-grouped)]/50 p-4">
          <div className="mb-3 text-[11.5px] font-semibold text-[var(--label-tertiary)] uppercase">
            Volar 类型上下文演变链
          </div>
          <div className="space-y-2">
            {steps.list.map((st, idx) => (
              <div key={st.label}>
                <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-elevated)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <code className="font-mono text-[12.5px] font-semibold text-[var(--label-primary)]">
                      {st.label}
                    </code>
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--label-secondary)]">
                    {st.mechanism}
                  </div>
                  <div className="mt-2 rounded-lg bg-[var(--code-bg)] px-2.5 py-1.5 font-mono text-[11.5px] text-[var(--sys-purple)]">
                    TMeta = {st.metaType}
                  </div>
                </div>
                {idx < steps.list.length - 1 && (
                  <div className="flex justify-center py-1">
                    <ArrowDown className="h-3.5 w-3.5 text-[var(--label-tertiary)]" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
