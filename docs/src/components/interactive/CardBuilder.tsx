import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  Minus,
  Plus,
  Sparkles,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ELEMENTS, getElementMeta, type ElementId } from "@/lib/elements";
import { useRouter } from "@/lib/router";

type AnatomyPart =
  | "identity"
  | "tags"
  | "health"
  | "energy"
  | "skill1"
  | "skill2"
  | "talent"
  | null;

const WEAPONS = [
  { id: "catalyst", label: "法器 catalyst" },
  { id: "sword", label: "单手剑 sword" },
  { id: "pole", label: "长柄 pole" },
  { id: "claymore", label: "双手剑 claymore" },
  { id: "bow", label: "弓 bow" },
] as const;

const REGIONS = [
  { id: "mondstadt", label: "海港 harbor" },
  { id: "liyue", label: "岩城 citadel" },
  { id: "inazuma", label: "雷岛 isle" },
  { id: "sumeru", label: "雨林 forest" },
  { id: "fontaine", label: "水都 court" },
  { id: "natlan", label: "火山 ridge" },
] as const;

function sanitizeIdent(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_$]/g, "");
  if (!cleaned) return fallback;
  return /^[A-Z]/.test(cleaned)
    ? cleaned
    : cleaned[0].toUpperCase() + cleaned.slice(1);
}

const REGION_TAG_MAP: Record<string, string> = {
  mondstadt: "harbor",
  liyue: "citadel",
  inazuma: "isle",
  sumeru: "forest",
  fontaine: "court",
  natlan: "ridge",
};

function cap(id: string): string {
  return id[0].toUpperCase() + id.slice(1);
}

export function CardBuilder({
  title = "可视化角色卡设计器 & .gts 语法解剖",
}: {
  title?: string;
}) {
  const { navigate } = useRouter();
  const [element, setElement] = useState<ElementId>("hydro");
  const [weapon, setWeapon] = useState<string>("catalyst");
  const [region, setRegion] = useState<string>("mondstadt");
  const [charId, setCharId] = useState<number>(1201);
  const [charName, setCharName] = useState<string>("TideSinger");
  const [since, setSince] = useState<string>("v1.0.0");
  const [health, setHealth] = useState<number>(12);
  const [energy, setEnergy] = useState<number>(3);
  const [skill1Name, setSkill1Name] = useState<string>("WaterBolt");
  const [skill1Cost, setSkill1Cost] = useState<number>(1);
  const [skill1Dmg, setSkill1Dmg] = useState<number>(1);
  const [skill2Name, setSkill2Name] = useState<string>("TideHymn");
  const [skill2Cost, setSkill2Cost] = useState<number>(3);
  const [skill2Heal, setSkill2Heal] = useState<number>(4);
  const [includeTalent, setIncludeTalent] = useState<boolean>(true);

  const [hoveredPart, setHoveredPart] = useState<AnatomyPart>(null);
  const [codeTab, setCodeTab] = useState<"gts" | "js">("gts");
  const [compiledJs, setCompiledJs] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const elMeta = getElementMeta(element);
  const safeChar = sanitizeIdent(charName, "Barbara");
  const safeS1 = sanitizeIdent(skill1Name, "NormalStrike");
  const safeS2 = sanitizeIdent(skill2Name, "ElementalBurst");

  const regionTag = REGION_TAG_MAP[region] ?? region;

  const codeLines = useMemo(() => {
    const diceEnum = `DiceType.${cap(element)}`;
    const dmgEnum = `DamageType.${cap(element)}`;
    const lines: { text: string; part: AnatomyPart }[] = [
      {
        text: `import { $, DamageType, DiceType } from "@my-game/provider/data";`,
        part: null,
      },
      { text: ``, part: null },
      { text: `define skill {`, part: "skill1" },
      { text: `  id ${charId}1 as private ${safeS1};`, part: "skill1" },
      { text: `  skillType normal;`, part: "skill1" },
      { text: `  cost ${diceEnum}, ${skill1Cost};`, part: "skill1" },
      { text: `  cost DiceType.Void, 2;`, part: "skill1" },
      { text: `  :damage(${dmgEnum}, ${skill1Dmg});`, part: "skill1" },
      { text: `};`, part: "skill1" },
      { text: ``, part: null },
      { text: `define skill {`, part: "skill2" },
      { text: `  id ${charId}3 as private ${safeS2};`, part: "skill2" },
      { text: `  skillType burst;`, part: "skill2" },
      { text: `  cost ${diceEnum}, ${skill2Cost};`, part: "skill2" },
      { text: `  cost DiceType.Energy, ${energy};`, part: "energy" },
      { text: `  :heal(${skill2Heal}, $.my.character);`, part: "skill2" },
      { text: `};`, part: "skill2" },
      { text: ``, part: null },
      { text: `define character {`, part: "identity" },
      { text: `  id ${charId} as ${safeChar};`, part: "identity" },
      { text: `  since "${since}";`, part: "identity" },
      { text: `  tags ${element}, ${weapon}, ${regionTag};`, part: "tags" },
      { text: `  health ${health};`, part: "health" },
      { text: `  energy ${energy};`, part: "energy" },
      { text: `  skills ${safeS1}, ${safeS2};`, part: null },
      { text: `};`, part: "identity" },
    ];

    if (includeTalent) {
      lines.push(
        { text: ``, part: null },
        { text: `define card {`, part: "talent" },
        { text: `  id 2${charId}1 as ${safeChar}Talent;`, part: "talent" },
        { text: `  since "${since}";`, part: "talent" },
        { text: `  cost ${diceEnum}, 3;`, part: "talent" },
        { text: `  talent ${safeChar} {`, part: "talent" },
        { text: `    on staged {`, part: "talent" },
        { text: `      :useSkill(${safeS2});`, part: "talent" },
        { text: `    };`, part: "talent" },
        { text: `  };`, part: "talent" },
        { text: `};`, part: "talent" },
      );
    }

    return lines;
  }, [
    charId,
    safeChar,
    since,
    element,
    weapon,
    regionTag,
    health,
    energy,
    safeS1,
    skill1Cost,
    skill1Dmg,
    safeS2,
    skill2Cost,
    skill2Heal,
    includeTalent,
  ]);

  const gtsCode = useMemo(
    () => codeLines.map((l) => l.text).join("\n"),
    [codeLines],
  );

  useEffect(() => {
    if (codeTab !== "js") return;
    let cancelled = false;
    import("@/lib/transpile-client").then(({ compileGtsInBrowser }) => {
      if (cancelled) return;
      const res = compileGtsInBrowser(gtsCode);
      setCompiledJs(res.ok ? res.jsCode : `// ${res.error?.message ?? "Error"}`);
    });
    return () => {
      cancelled = true;
    };
  }, [gtsCode, codeTab]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(codeTab === "gts" ? gtsCode : compiledJs);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleOpenPlayground = async () => {
    const { encodeCodeToHash } = await import("@/lib/transpile-client");
    navigate(`/playground${encodeCodeToHash(gtsCode)}`);
  };

  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-grouped)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-[13.5px] font-semibold">{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-[var(--fill-tertiary)] p-0.5">
            <button
              type="button"
              onClick={() => setCodeTab("gts")}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                codeTab === "gts"
                  ? "bg-[var(--bg-elevated)] text-[var(--label-primary)] shadow-xs"
                  : "text-[var(--label-secondary)]"
              }`}
            >
              .gts 源码
            </button>
            <button
              type="button"
              onClick={() => setCodeTab("js")}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                codeTab === "js"
                  ? "bg-[var(--bg-elevated)] text-[var(--label-primary)] shadow-xs"
                  : "text-[var(--label-secondary)]"
              }`}
            >
              编译后 JS
            </button>
          </div>

          <button
            type="button"
            onClick={handleOpenPlayground}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[12px] font-medium text-[var(--accent)] hover:opacity-85"
          >
            <span>在 Playground 中运行</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Main 3-column Interactive Layout: Controls | Visual Card | Live Code */}
      <div className="grid grid-cols-1 divide-y divide-[var(--separator)] xl:grid-cols-[290px_290px_1fr] xl:divide-x xl:divide-y-0">
        {/* Column 1: Visual Parameter Inspector */}
        <div className="space-y-4 p-4 text-[12.5px]">
          <div>
            <div className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--label-tertiary)] uppercase">
              元素属性 (tags)
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {ELEMENTS.map((el) => {
                const active = el.id === element;
                return (
                  <button
                    key={el.id}
                    type="button"
                    title={`${el.label} (${el.id})`}
                    aria-label={`选择${el.label}元素`}
                    onClick={() => setElement(el.id)}
                    onMouseEnter={() => setHoveredPart("tags")}
                    onMouseLeave={() => setHoveredPart(null)}
                    style={
                      active
                        ? {
                            borderColor: el.color,
                            backgroundColor: `${el.color}1e`,
                          }
                        : undefined
                    }
                    className={`flex h-9 items-center justify-center rounded-xl border transition-all ${
                      active
                        ? "shadow-xs scale-105"
                        : "border-[var(--separator)] bg-[var(--bg-grouped)] opacity-75 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={el.iconUrl}
                      alt={el.label}
                      className="h-5 w-5"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                导出名 (as Name)
              </span>
              <input
                type="text"
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
                onFocus={() => setHoveredPart("identity")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2.5 py-1.5 font-mono text-[12px] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                数字 ID (id)
              </span>
              <input
                type="number"
                value={charId}
                onChange={(e) => setCharId(Number(e.target.value) || 1000)}
                onFocus={() => setHoveredPart("identity")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2.5 py-1.5 font-mono text-[12px] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                武器标签
              </span>
              <select
                value={weapon}
                onChange={(e) => setWeapon(e.target.value)}
                onFocus={() => setHoveredPart("tags")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2 py-1.5 text-[12px] focus:border-[var(--accent)] focus:outline-none"
              >
                {WEAPONS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                地区标签
              </span>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                onFocus={() => setHoveredPart("tags")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2 py-1.5 text-[12px] focus:border-[var(--accent)] focus:outline-none"
              >
                {REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Steppers for HP & Energy */}
          <div className="grid grid-cols-2 gap-2.5">
            <div
              onMouseEnter={() => setHoveredPart("health")}
              onMouseLeave={() => setHoveredPart(null)}
              className="rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] p-2.5"
            >
              <div className="text-[11px] text-[var(--label-secondary)]">
                生命值 (health)
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="减少生命值"
                  onClick={() => setHealth((v) => Math.max(4, v - 1))}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--bg-elevated)] border border-[var(--separator)] hover:border-[var(--accent)]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono text-[14px] font-semibold">
                  {health}
                </span>
                <button
                  type="button"
                  aria-label="增加生命值"
                  onClick={() => setHealth((v) => Math.min(20, v + 1))}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--bg-elevated)] border border-[var(--separator)] hover:border-[var(--accent)]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div
              onMouseEnter={() => setHoveredPart("energy")}
              onMouseLeave={() => setHoveredPart(null)}
              className="rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] p-2.5"
            >
              <div className="text-[11px] text-[var(--label-secondary)]">
                充能上限 (energy)
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="减少充能上限"
                  onClick={() => setEnergy((v) => Math.max(0, v - 1))}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--bg-elevated)] border border-[var(--separator)] hover:border-[var(--accent)]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono text-[14px] font-semibold">
                  {energy}
                </span>
                <button
                  type="button"
                  aria-label="增加充能上限"
                  onClick={() => setEnergy((v) => Math.min(4, v + 1))}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--bg-elevated)] border border-[var(--separator)] hover:border-[var(--accent)]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                普通攻击伤害
              </span>
              <input
                type="range"
                min={1}
                max={4}
                value={skill1Dmg}
                onChange={(e) => setSkill1Dmg(Number(e.target.value))}
                onMouseEnter={() => setHoveredPart("skill1")}
                onMouseLeave={() => setHoveredPart(null)}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                爆发治疗量
              </span>
              <input
                type="range"
                min={1}
                max={6}
                value={skill2Heal}
                onChange={(e) => setSkill2Heal(Number(e.target.value))}
                onMouseEnter={() => setHoveredPart("skill2")}
                onMouseLeave={() => setHoveredPart(null)}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                技能1名称
              </span>
              <input
                type="text"
                value={skill1Name}
                onChange={(e) => setSkill1Name(e.target.value)}
                onFocus={() => setHoveredPart("skill1")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2 py-1 font-mono text-[11.5px] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                技能2名称
              </span>
              <input
                type="text"
                value={skill2Name}
                onChange={(e) => setSkill2Name(e.target.value)}
                onFocus={() => setHoveredPart("skill2")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2 py-1 font-mono text-[11.5px] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                版本 since
              </span>
              <input
                type="text"
                value={since}
                onChange={(e) => setSince(e.target.value)}
                onFocus={() => setHoveredPart("identity")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2 py-1 font-mono text-[11.5px] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                普攻骰费
              </span>
              <input
                type="number"
                min={1}
                max={5}
                value={skill1Cost}
                onChange={(e) => setSkill1Cost(Number(e.target.value) || 1)}
                onFocus={() => setHoveredPart("skill1")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2 py-1 font-mono text-[11.5px] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--label-secondary)]">
                爆发骰费
              </span>
              <input
                type="number"
                min={1}
                max={5}
                value={skill2Cost}
                onChange={(e) => setSkill2Cost(Number(e.target.value) || 3)}
                onFocus={() => setHoveredPart("skill2")}
                onBlur={() => setHoveredPart(null)}
                className="mt-1 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-grouped)] px-2 py-1 font-mono text-[11.5px] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>

          <label
            onMouseEnter={() => setHoveredPart("talent")}
            onMouseLeave={() => setHoveredPart(null)}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--separator)] bg-[var(--bg-grouped)] px-3 py-2"
          >
            <span className="text-[12px] font-medium text-[var(--label-primary)]">
              附带天赋牌 (<code className="font-mono">talent &#123; ... &#125;</code>)
            </span>
            <input
              type="checkbox"
              checked={includeTalent}
              onChange={(e) => setIncludeTalent(e.target.checked)}
              className="accent-[var(--accent)]"
            />
          </label>
        </div>

        {/* Column 2: Visual Interactive TCG Card Preview */}
        <div className="flex flex-col items-center justify-center bg-[var(--bg-grouped)]/70 p-4">
          <div
            style={{
              borderColor: `${elMeta.color}55`,
              background: `linear-gradient(160deg, ${elMeta.color}18 0%, var(--bg-elevated) 48%)`,
            }}
            className="w-full max-w-[252px] rounded-[22px] border p-4 shadow-[var(--shadow-card)] transition-colors"
          >
            {/* Top Bar: HP + Element + Energy */}
            <div className="flex items-start justify-between">
              <button
                type="button"
                onMouseEnter={() => setHoveredPart("health")}
                onMouseLeave={() => setHoveredPart(null)}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--sys-red-soft)] px-2.5 py-1 text-[13px] font-bold text-[var(--sys-red)] transition-transform hover:scale-105"
              >
                <Heart className="h-3.5 w-3.5 fill-current" />
                <span>{health}</span>
              </button>

              <button
                type="button"
                onMouseEnter={() => setHoveredPart("tags")}
                onMouseLeave={() => setHoveredPart(null)}
                style={{ backgroundColor: `${elMeta.color}22` }}
                className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--separator)] transition-transform hover:scale-105"
              >
                <img src={elMeta.iconUrl} alt={elMeta.label} className="h-6 w-6" />
              </button>

              <button
                type="button"
                onMouseEnter={() => setHoveredPart("energy")}
                onMouseLeave={() => setHoveredPart(null)}
                className="flex flex-col items-end gap-1 rounded-xl px-1.5 py-1 transition-colors hover:bg-[var(--fill-tertiary)]"
                title={`充能上限：${energy}`}
              >
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--sys-orange)]">
                  <Zap className="h-3 w-3 fill-current" />
                  <span>{energy}</span>
                </span>
                <div className="flex gap-0.5">
                  {Array.from({ length: Math.max(1, energy) }).map((_, i) => (
                    <span
                      key={i}
                      style={{
                        backgroundColor:
                          energy === 0 ? "transparent" : elMeta.color,
                      }}
                      className="h-2 w-2 rounded-full border border-[var(--separator-strong)]"
                    />
                  ))}
                </div>
              </button>
            </div>

            {/* Character Identity */}
            <button
              type="button"
              onMouseEnter={() => setHoveredPart("identity")}
              onMouseLeave={() => setHoveredPart(null)}
              className="mt-4 w-full rounded-xl p-1.5 text-left transition-colors hover:bg-[var(--fill-tertiary)]"
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-[var(--label-tertiary)]">
                <span>ID #{charId}</span>
                <span>{since}</span>
              </div>
              <div className="mt-0.5 truncate text-[19px] font-bold tracking-tight text-[var(--label-primary)]">
                {safeChar}
              </div>
            </button>

            {/* Tags */}
            <button
              type="button"
              onMouseEnter={() => setHoveredPart("tags")}
              onMouseLeave={() => setHoveredPart(null)}
              className="mt-2 flex w-full flex-wrap gap-1 rounded-xl p-1 text-left transition-colors hover:bg-[var(--fill-tertiary)]"
            >
              {[element, weapon, regionTag].map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-[var(--separator)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--label-secondary)]"
                >
                  {t}
                </span>
              ))}
            </button>

            {/* Skills List */}
            <div className="mt-3 space-y-2 border-t border-[var(--separator)] pt-3">
              <button
                type="button"
                onMouseEnter={() => setHoveredPart("skill1")}
                onMouseLeave={() => setHoveredPart(null)}
                className="w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-canvas)]/80 p-2.5 text-left transition-all hover:border-[var(--accent)]"
              >
                <div className="flex items-center justify-between">
                  <span className="truncate font-mono text-[12px] font-semibold text-[var(--label-primary)]">
                    {safeS1}
                  </span>
                  <span
                    style={{ color: elMeta.color }}
                    className="font-mono text-[11px] font-bold"
                  >
                    {skill1Cost} 骰
                  </span>
                </div>
                <div className="mt-1 text-[11.5px] text-[var(--label-secondary)]">
                  造成 {skill1Dmg} 点物理伤害
                </div>
              </button>

              <button
                type="button"
                onMouseEnter={() => setHoveredPart("skill2")}
                onMouseLeave={() => setHoveredPart(null)}
                className="w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-canvas)]/80 p-2.5 text-left transition-all hover:border-[var(--accent)]"
              >
                <div className="flex items-center justify-between">
                  <span className="truncate font-mono text-[12px] font-semibold text-[var(--label-primary)]">
                    {safeS2}
                  </span>
                  <span
                    style={{ color: elMeta.color }}
                    className="font-mono text-[11px] font-bold"
                  >
                    {skill2Cost} 骰 + {energy} 充能
                  </span>
                </div>
                <div className="mt-1 text-[11.5px] text-[var(--label-secondary)]">
                  造成 2 点{elMeta.label}元素伤害，全队治疗 {skill2Heal} 点
                </div>
              </button>
            </div>
          </div>

          <p className="mt-3 text-center text-[11.5px] text-[var(--label-tertiary)]">
            将鼠标悬停在卡片任意区块上，右侧同步高亮对应 GTS 源码行
          </p>
        </div>

        {/* Column 3: Synchronized Highlighted Code */}
        <div className="flex flex-col bg-[var(--code-bg)]">
          <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--code-header-bg)] px-3.5 py-2 text-[11.5px] text-[var(--label-secondary)]">
            <span className="font-mono">
              {codeTab === "gts"
                ? "character.gts（实时生成）"
                : "character.js（@gi-tcg/gts-transpiler 输出）"}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[var(--fill-tertiary)] hover:text-[var(--label-primary)]"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-[var(--sys-green)]" />
                  <span>已复制</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>复制</span>
                </>
              )}
            </button>
          </div>

          <div className="max-h-[470px] flex-1 overflow-auto p-3 font-mono text-[12px] leading-[1.65]">
            {codeTab === "gts" ? (
              <div className="space-y-0.5">
                {codeLines.map((line, i) => {
                  const highlighted =
                    hoveredPart !== null && line.part === hoveredPart;
                  const dimmed =
                    hoveredPart !== null &&
                    line.part !== null &&
                    line.part !== hoveredPart;
                  return (
                    <div
                      key={i}
                      className={`flex gap-3 rounded-md px-2 transition-all ${
                        highlighted
                          ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium ring-1 ring-[var(--accent)]/40"
                          : dimmed
                            ? "opacity-45"
                            : ""
                      }`}
                    >
                      <span className="w-5 shrink-0 select-none text-right text-[11px] text-[var(--label-tertiary)]">
                        {i + 1}
                      </span>
                      <span className="whitespace-pre">{line.text || " "}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <pre className="m-0 whitespace-pre text-[var(--label-primary)]">
                {compiledJs || "// 正在编译…"}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
