import { fileInput } from "@ui-sdk/core/file-input"
import { imageCropper } from "@ui-sdk/core/image-cropper"
import { html } from "hono/html"
import { photoMaxBytes, photoPickMaxBytes } from "../limits.ts"
import { photoTypes, state } from "../state.ts"
import { hostOptions, part } from "../ui/ssr.ts"
import s from "./photo.module.css"

/** Upload a photo and crop it to a circle. Picking a file opens the cropper; public/components.js
 * crops to a 256 px PNG after each change and puts it in the file input, so the form's own post
 * sends the cropped image. Without JS, the native file input uploads the photo as it is, and the
 * avatar's CSS covers the circle. The server replaces the whole card after a save. */
export function photoCard() {
  const fileOptions = { id: "photo-input", name: "photo", accept: photoTypes, maxSize: photoPickMaxBytes }
  const f = fileInput(fileOptions)
  const cropOptions = { id: "photo-cropper", mode: "frame", aspectRatio: 1, shape: "circle", maxZoom: 4 } as const
  const c = imageCropper(cropOptions)
  const visibleInput = { style: undefined, "aria-hidden": undefined, tabindex: undefined, id: "photo-file" }
  const custom = state.photo?.startsWith("/photo/")
  return html`<div id="photo-card" class="${s.card}">
    <form
      method="post"
      action="/profile/photo"
      enctype="multipart/form-data"
      class="${s.form}"
      data-signals__root="${JSON.stringify({ photoChosen: false })}"
      data-on:submit__prevent="@post('/profile/photo', {contentType: 'form'})"
      data-indicator:saving-photo__root
    >
      <div>
        <h2>Photo</h2>
        <p class="${s.muted}">
          PNG, JPEG, WebP or GIF. It's cropped to a small square before it's uploaded; without JavaScript, choose one up
          to ${photoMaxBytes / 1024} KB.
        </p>
      </div>
      <r-file-input
        ${hostOptions(fileInput, fileOptions)}
        ${part(f, "root")}
        data-cropper="photo-cropper"
        data-on:valuechange="$photoChosen = evt.detail.value.length > 0"
      >
        <label for="photo-file" class="${s.fallbackLabel}">Choose a photo</label>
        <input ${part(f, "input", {}, visibleInput)} />
        <file-input-dropzone ${part(f, "dropzone")} class="${s.dropzone}">
          <span>Drop an image here, or</span>
          <button ${part(f, "trigger")}>Choose a photo</button>
        </file-input-dropzone>
      </r-file-input>
      <r-image-cropper
        ${hostOptions(imageCropper, cropOptions)}
        ${part(c, "root")}
        aria-label="Crop your photo"
        data-file-input="photo-file"
        data-show="$photoChosen"
        style="display: none"
        class="${s.cropper}"
      >
        <image-cropper-viewport ${part(c, "viewport")} class="${s.viewport}">
          <img ${part(c, "image")} alt="Your new photo" />
          <image-cropper-selection ${part(c, "selection")}></image-cropper-selection>
        </image-cropper-viewport>
        <div class="${s.row}">
          <input ${part(c, "zoom")} />
          <button ${part(c, "rotate")}>Rotate</button>
        </div>
      </r-image-cropper>
      <div class="${s.actions}">
        <button
          type="submit"
          data-slot="button"
          data-variant="solid"
          data-attr:disabled="!$photoChosen"
          data-attr:aria-busy="$savingPhoto ? 'true' : false"
        >
          Save photo
        </button>
      </div>
    </form>
    ${
      custom
        ? html`<form
            method="post"
            action="/profile/photo/remove"
            data-on:submit__prevent="@post('/profile/photo/remove')"
            class="${s.actions}"
          >
            <button type="submit" data-slot="button">Remove photo</button>
          </form>`
        : ""
    }
  </div>`
}
