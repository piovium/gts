# GamingTS documentation

Run these commands from the repository root after installing the workspace dependencies.

| Command | Purpose |
| --- | --- |
| `pnpm --filter @gi-tcg/gts-docs dev` | Preview the site at http://localhost:3000 |
| `pnpm --filter @gi-tcg/gts-docs types:check` | Generate the MDX collection and check TypeScript |
| `pnpm --filter @gi-tcg/gts-docs build` | Build and prerender the site |

Pages and navigation live in [content/docs](content/docs). The [architecture figures](public/figures) are standalone SVGs.
