# GamingTS

![Gaming](https://static.wikia.nocookie.net/gensin-impact/images/4/48/Icon_Emoji_Paimon%27s_Paintings_30_Gaming_4.png/revision/latest?cb=20240207044116)

A TypeScript extension for writing Genius Invokation TCG cards.

## A Quick Glance

```ts
/**
 * @id 1201
 * @name 芭芭拉
 * @description
 * 无论何时都能治愈人心。
 */
define character {
  id 1201 as Barbara;
  since "v3.3.0";
  tags hydro, catalyst, mondstadt;
  health 10;
  energy 3;
  skills WhisperOfWater;
}

/**
 * @id 12012
 * @name 演唱，开始♪
 * @description
 * 造成1点水元素伤害，召唤歌声之环。
 */
define skill {
  id 12011 as WhisperOfWater;
  cost DiceType.Hydro, 3;
  :damage(DamageType.Hydro, 1);
  :summon(MelodyLoop);
}

/**
 * @id 112011
 * @name 歌声之环
 * @description
 * 结束阶段：治疗所有我方角色1点，然后对我方出战角色附着水元素。
 * 可用次数：2
 */
define summon {
  id 112011 as MelodyLoop;
  on endPhase {
    usage 2;
    hint DamageType.Heal, 1;
    :heal(1, $.my.character);
    :apply(DamageType.Hydro, $.my.active);
  }
}
```

## Editors using LSP

Install TypeScript 7.1 or later and `@gi-tcg/gts-content-mapper` in the
project. Add the mapper at the top level of `tsconfig.json`.

```json
{
  "contentMappers": [{ "package": "@gi-tcg/gts-content-mapper" }],
  "include": ["src/**/*.ts", "src/**/*.gts"]
}
```

Run two independent language servers in the same workspace.

| Server | Documents | Features |
| --- | --- | --- |
| `tsc --lsp --stdio` | TS, JS and GTS | Semantic tokens, type checking, navigation, rename, hover, ordinary completions |
| `gts-language-server --stdio` | GTS | Attribute ranges, `~action` CodeLens, parser diagnostics, shortcut completions and attribute signature help |

Send open, change and close notifications for `.gts` files to both servers
with language ID `gaming-ts`. Enable `initializationOptions.runExternalCode`
on the TS server only when you trust the project and its mapper.

Register one custom request handler on the GTS client before startup.
`packageJsonPath` must be the absolute path to the **running TS server's**
`typescript/package.json`. Return a fresh pipe for every request.

```ts
gts.onRequest("gamingTs/typescriptApiConnection", async () => {
  const { pipe } = await ts.sendRequest("custom/initializeAPISession", {});
  return { pipe, packageJsonPath };
});
```

The GTS server loads the matching SDK and queries the TS server directly.
The client can return `null` when TS is unavailable. Attribute ranges, CodeLens
and parser diagnostics work independently. Send `gamingTs/attributeRanges`
with `{ textDocument: { uri } }` to get two arrays of LSP ranges, `attributes`
and `unquotedStringLiterals`. VS Code and the Monaco example use these ranges
to italicize attribute names and color unquoted string values.

For command-line checking in a trusted project, run
`pnpm exec tsc --noEmit --runExternalCode`.
