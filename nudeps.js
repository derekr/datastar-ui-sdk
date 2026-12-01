// nudeps copies the browser's npm dependencies into public/client_modules and writes an
// import map (public/importmap.js), so public/*.js can use bare specifiers like
// "@ui-sdk/core/tabs" with no bundler. See https://nudeps.dev/config/.
export default {
	dir: "public/client_modules",
	map: "public/importmap.js",
	overrides: {
		// Server-only packages: keep them out of the browser's import map.
		"@hono/node-server": { include: false },
		"@starfederation/datastar-sdk": { include: false },
		hono: { include: false },
		lightningcss: { include: false },
	},
}
