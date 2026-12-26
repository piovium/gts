# GamingTS

GamingTS extends TypeScript with declarative `define` statements in `.gts` modules. A provider supplies the available attributes, their types and their behavior.

- [User guide](https://gts.piovium.org/docs/user-guide) · Project setup and syntax
- [Runtime guide](https://gts.piovium.org/docs/runtime-guide) · Provider and ViewModel development
- [Internal notes](https://gts.piovium.org/docs/internal) · Repository architecture

## Development

Use Node.js 26 or later and the pnpm version pinned in `package.json`.

```sh
pnpm install
pnpm build
pnpm test
```

The [local example](examples/local) consumes the [example provider](examples/provider). The [web example](examples/web) runs the editor integration in browser workers. See [docs](docs) to preview the documentation.
