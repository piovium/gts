export interface GtsPreset {
  id: string;
  label: string;
  description: string;
  code: string;
}

export const GTS_PRESETS: GtsPreset[] = [
  {
    id: "barbara",
    label: "TideSinger & 水之环",
    description: "角色、召唤物、技能与 talent 天赋牌组合",
    code: `import { $, DamageType, DiceType } from "@my-game/provider/data";

define summon {
  id 112011 as WaterRing;
  hint DamageType.Heal, 1;
  on endPhase {
    usage 2;
    :damage(DamageType.Heal, 1, $.my.character);
    :apply(DamageType.Hydro, $.my.active);
  };
};

define skill {
  id 12011 as private WaterBolt;
  skillType normal;
  cost DiceType.Hydro, 1;
  cost DiceType.Void, 2;
  :damage(DamageType.Hydro, 1);
};

define skill {
  id 12012 as private RingCast;
  skillType elemental;
  cost DiceType.Hydro, 3;
  :damage(DamageType.Hydro, 1);
  :summon(WaterRing);
};

define character {
  id 1201 as TideSinger;
  since "v1.0.0";
  tags hydro, catalyst, harbor;
  health 12;
  energy 3;
  skills WaterBolt, RingCast;
};

define card {
  id 212011 as TideBlessing;
  since "v1.0.0";
  cost DiceType.Hydro, 3;
  talent TideSinger {
    on staged {
      :useSkill(RingCast);
    };
  };
};`,
  },
  {
    id: "frozen",
    label: "FrostSeal 与条件过滤",
    description: "on 事件、when 快捷表达式与 :dispose()",
    code: `import { DamageType } from "@my-game/provider/data";

define status {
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
  },
  {
    id: "raiden",
    label: "StormWarden · 愿力追踪",
    description: "variable range、:variables.resolve += 1 与被动技能块",
    code: `import { $, DamageType, DiceType } from "@my-game/provider/data";

define summon {
  id 114011 as ThunderEye;
  hint DamageType.Electro, 1;
  on endPhase {
    usage 3;
    :damage(DamageType.Electro, 1);
  };
  on increaseSkillDamage {
    when :( :e.viaSkillType("burst") );
    :e.increaseDamage(1);
  };
};

define status {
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
};

define skill {
  id 14013 as ThunderBurst;
  skillType burst;
  cost DiceType.Electro, 3;
  cost DiceType.Energy, 2;
  :damage(DamageType.Electro, 3);
  :gainEnergy(2, $.my.character.exclude(:self));
};

define skill {
  id 14014 as ThunderPassive;
  skillType passive {
    on battleBegin {
      :characterStatus(ResolveMark);
    };
    on revive {
      :characterStatus(ResolveMark);
    };
  };
};`,
  },
  {
    id: "usage-meta",
    label: "扩展 & VitalitySeal",
    description: "define extension、associateExtension 与 autoDecrease false",
    code: `import { DiceType } from "@my-game/provider/data";

define extension {
  idHint 322001 as SupportDiscardTracker;
  schema ({
    discardedSupportCount: "pair<number>",
  });
  initialState ({
    discardedSupportCount: [0, 0],
  });
  description "记录双方支援区弃置卡牌的数量";
  mutateWhen onDispose,
    ((st, e) => {
      if (!e.isDiscardOrTuning() && e.entity.definition.type === "support") {
        st.discardedSupportCount[e.who]++;
      }
    });
};

define card {
  id 322001 as ArchivistAlly;
  since "v1.0.0";
  cost DiceType.Aligned, 1;
  associateExtension SupportDiscardTracker;
  support ally {
    variable recordCount, 0;
    on staged {
      :variables.recordCount = Math.min(
        :getExtensionState().discardedSupportCount[:self.who],
        6,
      );
    };
  };
};

define status {
  id 122 as VitalitySeal;
  tags healBlock;
  on decreaseHealed {
    when :( :e.healInfo.healKind !== "distribution" );
    usage 1 {
      append;
      autoDecrease false;
    };
    const deducted = Math.min(:variables.usage, :e.expectedValue);
    :e.decreaseHeal(deducted);
    :consumeUsage(deducted);
  };
};`,
  },
  {
    id: "ts-interop",
    label: "TypeScript 互操作",
    description: "ESM 导入导出、类型标注与可擦除语法",
    code: `import { DamageType, DiceType } from "@my-game/provider/data";
import { WaterRing } from "./commons.gts";

export type ElementTag = "hydro" | "pyro" | "electro";

export const calcBonus = (stacks: number): number => {
  return Math.min(stacks, 3) as number;
};

define skill {
  id 19001 as private CustomStrike;
  skillType elemental;
  cost DiceType.Hydro, 3;
  :summon(WaterRing);
  const bonus = calcBonus(2);
  :damage(DamageType.Hydro, 1 + bonus);
};`,
  },
];

export function getPresetById(id?: string): GtsPreset {
  return GTS_PRESETS.find((p) => p.id === id) ?? GTS_PRESETS[0];
}
