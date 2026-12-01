// Bundles the parts of @ui-sdk/core the Rocket adapter needs into one browser module.
// The renderer entry is internal to ui-sdk and can change in any release; pin @ui-sdk/core exactly.
import { build } from "esbuild"

await build({
  stdin: {
    contents: `
      export { alertDialog } from "@ui-sdk/core/alert-dialog"
      export { combobox } from "@ui-sdk/core/combobox"
      export { command } from "@ui-sdk/core/command"
      export { dialog } from "@ui-sdk/core/dialog"
      export { menu } from "@ui-sdk/core/menu"
      export { progress } from "@ui-sdk/core/progress"
      export { radioGroup } from "@ui-sdk/core/radio"
      export { select } from "@ui-sdk/core/select"
      export { slider } from "@ui-sdk/core/slider"
      export { switchPrimitive } from "@ui-sdk/core/switch"
      export { tabs } from "@ui-sdk/core/tabs"
      export { toast, toastRegion } from "@ui-sdk/core/toast"
      export { tooltip } from "@ui-sdk/core/tooltip"
      export {
        applyAttrs, attrs, bind, conditional, connect, present,
        releaseAttrs, renderVersion, schemaOf, subscribe,
      } from "@ui-sdk/core/renderer"
    `,
    resolveDir: process.cwd(),
    loader: "js",
  },
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  legalComments: "eof",
  outfile: "public/vendor/ui-sdk-core.js",
})
