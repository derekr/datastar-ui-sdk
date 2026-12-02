# Notice

This project's own code is under the Beer-Ware license (`LICENSE`). It includes third-party code
under other licenses:

- **`public/vendor/`**: Datastar with Rocket (MIT) and ui-sdk (Apache-2.0). See
  [`public/vendor/LICENSES.md`](public/vendor/LICENSES.md) for each file and the license texts.
- **`.agents/skills/ui-sdk/`** (also linked from `.claude/skills/ui-sdk`): the ui-sdk agent skill,
  from [vercel-labs/ui](https://github.com/vercel-labs/ui) (`packages/core/skills/ui-sdk`, pinned in
  `skills-lock.json`), under Apache-2.0. The license text is in
  [`public/vendor/LICENSE-ui-sdk.txt`](public/vendor/LICENSE-ui-sdk.txt).

Dependencies installed from npm, including those bundled into the Netlify server build, carry
their own licenses in `node_modules/`.
