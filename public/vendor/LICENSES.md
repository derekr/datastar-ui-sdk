# Licenses of the vendored files

These files are copies or builds of third-party code. They keep their own licenses, not this
project's (see `/LICENSE`).

| File | Source | License |
| --- | --- | --- |
| `datastar-rocket.js`, `datastar-rocket.d.ts` | [Datastar](https://github.com/starfederation/datastar) v1.0.5, `bundles/datastar-rocket.js` | MIT, © Star Federation: [`LICENSE-datastar.txt`](LICENSE-datastar.txt) |
| `ui-sdk-core.js` | Built from [`@ui-sdk/core`](https://ui-sdk.dev) 0.1.0-beta.23 by `scripts/vendor-ui-core.mjs` | Apache-2.0: [`LICENSE-ui-sdk.txt`](LICENSE-ui-sdk.txt) |
| `ui-sdk.css` | `@ui-sdk/core` 0.1.0-beta.23, `dist/web.css`, unchanged | Apache-2.0: [`LICENSE-ui-sdk.txt`](LICENSE-ui-sdk.txt) |

`ui-sdk-core.js` is a bundle of `@ui-sdk/core`'s modules: it changes how they're packaged, not
what they do. When you re-vendor a file or add one, update this table and the license texts.
