export interface GtsPreset {
  id: string;
  label: string;
  description: string;
  code: string;
}

export const GTS_PRESETS: GtsPreset[] = [
  {
    id: "barbara",
    label: "芭芭拉 & 歌声之环",
    description: "角色、技能与结束阶段治疗召唤物",
    code: `import { DamageType, DiceType } from "./enums";

/**
 * @id 1201
 * @name 芭芭拉
 */
define character {
  id 1201 as Barbara;
  since "v3.3.0";
  tags hydro, catalyst, mondstadt;
  health 10;
  energy 3;
  skills WhisperOfWater;
}

define skill {
  id 12011 as private WhisperOfWater;
  cost DiceType.Hydro, 3;
  :damage(DamageType.Hydro, 1);
  :summon(MelodyLoop);
}

define summon {
  id 112011 as MelodyLoop;
  usage 2;
  on endPhase {
    hint DamageType.Heal, 1;
    :heal(1, :queryAll(:$.my.character));
    :apply(DamageType.Hydro, :query(:$.my.active));
  };
}`,
  },
  {
    id: "frozen",
    label: "冻结状态与事件过滤",
    description: "on 事件、when 快捷表达式与 :dispose()",
    code: `import { DamageType } from "./enums";

define status {
  id 106 as Frozen;
  oneDuration;
  tags disableSkill;
  on increaseDamaged {
    when :( [DamageType.Pyro, DamageType.Physical].includes(:e.type) );
    :e.increaseDamage(2);
    :dispose();
  };
}`,
  },
  {
    id: "raiden",
    label: "雷电将军 · 诸愿百眼",
    description: "variable 追踪、listenTo 与条件增伤",
    code: `import { DamageType, DiceType } from "./enums";

define summon {
  id 114071 as EyeOfStormyJudgment;
  usage 3;
  on endPhase {
    hint DamageType.Electro, 1;
    :damage(DamageType.Electro, 1);
  };
}

define status {
  id 114072 as ChakraDesiderataStatus;
  variable chakra, 0;
  on useSkill {
    when :( :e.isSkillType("burst") && :e.skill.caller.id !== :self.master.id );
    listenTo samePlayer;
    :addVariableWithMax("chakra", 1, 3);
  };
  on increaseSkillDamage {
    when :( :e.via.definition.id === SecretArtMusouShinsetsu );
    const count = :getVariable("chakra");
    if (count > 0) {
      :e.increaseDamage(count);
      :setVariable("chakra", 0);
    }
  };
}

define skill {
  id 14073 as SecretArtMusouShinsetsu;
  skillType burst;
  cost DiceType.Electro, 3;
  cost DiceType.Energy, 2;
  :damage(DamageType.Electro, 3);
  :gainEnergy(2, "all my characters and not @self");
}`,
  },
  {
    id: "usage-meta",
    label: "嵌套 Usage & Meta 回传",
    description: "usage 命名子块、append 嵌套块与 TS 辅助函数",
    code: `import { DamageType } from "./enums";

const getLimit = (usage: number) => ({
  value: usage + 1,
});

define summon {
  id 112011 as MelodyLoop;
  usage 2 {
    name not_a_usage;
    append {
      limit getLimit(5)?.value;
      value 1;
    };
    "visible";
  };
  on endPhase {
    variable bar, 0;
    when :( !:$.my );
    hint DamageType.Heal, 1;
    const currentUsage = :getVariable("not_a_usage");
    void (1 + currentUsage);
    :heal(1, :queryAll(:$.my.character));
  };
}`,
  },
  {
    id: "ts-interop",
    label: "TypeScript 互操作",
    description: "ESM 导入导出、类型标注与可擦除语法",
    code: `import { MelodyLoop } from "./commons.gts";

export type ElementTag = "hydro" | "pyro" | "electro";

export const calcBonus = (stacks: number): number => {
  return Math.min(stacks, 3) as number;
};

define skill {
  id 19001 as private CustomStrike;
  skillType elemental;
  :summon(MelodyLoop);
  const bonus = calcBonus(2);
  :damage("hydro", 1 + bonus);
}`,
  },
];

export function getPresetById(id?: string): GtsPreset {
  return GTS_PRESETS.find((p) => p.id === id) ?? GTS_PRESETS[0];
}
