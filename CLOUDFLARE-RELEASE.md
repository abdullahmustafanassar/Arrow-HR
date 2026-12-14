# Arrow HR production releases

Cloudflare Workers Builds tracks `release/cloudflare` for the existing `arrow-hr-pilot` Worker. This branch contains the currently released landing and private pilot. Feature branches and the separate enterprise preview are not production releases. The Worker’s custom domain, storage binding, and runtime secrets are preserved. Runtime secrets are managed in Cloudflare, never committed.

Build command: `npm test`. Deploy command: `npx --yes wrangler@4.173.1 deploy --keep-vars`. Run build and deploy from the repository root with Node 24. Keep preview builds disabled for this Worker. Only merge reviewed updates into this release branch and verify both landing locales, the demo availability endpoint and unauthenticated portal data denial. Roll back via the Worker’s previous deployed version if these checks fail.

To verify the connection without changing application files, push a documentation-only commit to the release branch. In Cloudflare, check that the commit passed the build and became the active production deployment.
