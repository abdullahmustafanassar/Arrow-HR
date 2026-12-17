# Arrow HR upload picker

The portal loads the official MIT-licensed Dropzone 5.9.3 minified browser build from its own origin. Source: https://www.npmjs.com/package/dropzone/v/5.9.3 . The unmodified vendored file's SHA-256 is `b82753e852e463afbaf17ce6e1ff4ed2eb079c93dd2afd10d2bb285ef2dc84fe`; the adjacent license is from the same package.

Dropzone is a selection interface only: no scanning, automatic upload, thumbnails, or external service. It enhances private employee documents, admin-managed employee/profile photos (including linked user profiles), workspace blog covers, and workspace event covers. The native file input remains available on mobile and keyboard; it continues working if Dropzone fails to load. Account Management does not offer a separate user-photo record. Queue filenames are rendered as text. Batch upload still uses the existing authenticated per-file request with the server-side MIME/byte checks, limits, permissions and private storage unchanged. Profile images and covers retain the existing image normalization before transport.

Verify with `npm test` and the optional `node test/browser-dropzone-smoke.cjs` (with Playwright Core and Chromium installed, or configured through `PLAYWRIGHT_CORE` / `CHROME_BIN`). The browser test runs only on loopback with a disposable in-memory database and fictional records.

## Production-shaped browser check, without deploy

Use Node 24, Wrangler 4.175.0 (Miniflare 5.20261210.1) and Playwright Core with Chromium. Build the existing release config with `wrangler deploy --dry-run --outdir <temporary-build> --config wrangler.jsonc`, then run `node test/worker-dropzone-browser-smoke.cjs <temporary-build>/cloudflare.js`. Set `MINIFLARE_MODULE`, `PLAYWRIGHT_CORE` and `CHROME_BIN` when the tools are installed elsewhere. No real credentials, data, remote bucket, deploy or network traffic from the browser are required. The harness intercepts requests to the canonical origin and serves them locally through the built Worker to exercise the real hosted gates with two synthetic workspaces.

The check covers the hosted multi-file view after reload, maximum five files, all four extensions, server rejection of a byte mismatch, generic names sent instead of user filenames, private owner-only downloads, and verified cleanup. A deliberate live smoke after release is still separate: use an authorized test workspace, synthetic documents only, and verify deletion of exactly the returned test object IDs. Do not treat the emulator as a production write or test.
