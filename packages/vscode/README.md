# GamingTS Language Features

VS Code language support for [GamingTS](https://gts.piovium.org) — a TypeScript-based DSL for defining Genius Invokation TCG cards.

## Setup

Enable TypeScript Native Preview with a TypeScript 7.1+ SDK and content mappers.
For a configured project, install `@gi-tcg/gts-content-mapper`, list it in the
top-level `contentMappers` array in `tsconfig.json` and include `.gts` files.
The extension contributes a bundled mapper for inferred projects.

## Formatting

Install [Prettier – Code formatter](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)
and add `prettier` and `@gi-tcg/prettier-plugin-gts` to your project's dev dependencies.
Enable the plugin in `.prettierrc` for **Format Document** and format on save.

```json
{
  "plugins": ["@gi-tcg/prettier-plugin-gts"]
}
```

GamingTS sets Prettier as the default formatter for `.gts` files. If you already
set `prettier.documentSelectors`, include `"**/*.gts"` in your list.

## Commands

| Command | Description |
|---------|-------------|
| `GamingTS: Restart Language Server` | Restarts both the TypeScript server and the GTS language server. |

## Extension Settings

All three editor decorations are enabled by default. When ranges overlap,
the first enabled decoration in this table takes priority.

| Setting | Effect |
| --- | --- |
| `gamingTs.decorations.elementIcons` | Adds icons and colors to element names. |
| `gamingTs.decorations.attributes` | Italicizes attribute names. |
| `gamingTs.decorations.unquotedStringLiterals` | Colors unquoted string values such as `catalyst` in `tags hydro, catalyst;`. |

Unquoted strings use the theme's `debugTokenExpression.string` color.

GTS configuration is read from the `gamingTs` field in your project's `package.json`. See the [GamingTS documentation](https://gts.piovium.org) for available options.
