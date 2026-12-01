// Bundles the parts of @ui-sdk/core the Rocket adapter needs into one browser module.
// The renderer entry is internal to ui-sdk and can change in any release; pin @ui-sdk/core exactly.
import { build } from "esbuild"

await build({
  stdin: {
    contents: `
      export { accordion } from "@ui-sdk/core/accordion"
      export { alertDialog } from "@ui-sdk/core/alert-dialog"
      export { avatar } from "@ui-sdk/core/avatar"
      export { checkbox } from "@ui-sdk/core/checkbox"
      export { collapsible } from "@ui-sdk/core/collapsible"
      export { colorPicker } from "@ui-sdk/core/color-picker"
      export { combobox } from "@ui-sdk/core/combobox"
      export { command } from "@ui-sdk/core/command"
      export { monthGrid } from "@ui-sdk/core/date"
      export { datePicker } from "@ui-sdk/core/date-picker"
      export { dialog } from "@ui-sdk/core/dialog"
      export { drawer } from "@ui-sdk/core/drawer"
      export { fileInput } from "@ui-sdk/core/file-input"
      export { hoverCard } from "@ui-sdk/core/hover-card"
      export { cropImage } from "@ui-sdk/core/image"
      export { imageCropper } from "@ui-sdk/core/image-cropper"
      export { menu } from "@ui-sdk/core/menu"
      export { meter } from "@ui-sdk/core/meter"
      export { numberInput } from "@ui-sdk/core/number-input"
      export { otpInput } from "@ui-sdk/core/otp-input"
      export { pagination } from "@ui-sdk/core/pagination"
      export { passwordInput } from "@ui-sdk/core/password-input"
      export { popover } from "@ui-sdk/core/popover"
      export { progress } from "@ui-sdk/core/progress"
      export { radioGroup } from "@ui-sdk/core/radio"
      export { segmentedControl } from "@ui-sdk/core/segmented-control"
      export { select } from "@ui-sdk/core/select"
      export { slider } from "@ui-sdk/core/slider"
      export { switchPrimitive } from "@ui-sdk/core/switch"
      export { tabs } from "@ui-sdk/core/tabs"
      export { timeInput } from "@ui-sdk/core/time-input"
      export { toast, toastRegion } from "@ui-sdk/core/toast"
      export { toggle, toggleGroup } from "@ui-sdk/core/toggle"
      export { toolbar } from "@ui-sdk/core/toolbar"
      export { tooltip } from "@ui-sdk/core/tooltip"
      export {
        applyAttrs, attrs, bind, conditional, connect, partState, present,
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
