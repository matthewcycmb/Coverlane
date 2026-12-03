# Empty production deployment — December 3, 2026

The initial Git push (`56e4796`) automatically deployed the repository through the existing Coverlane Vercel integration. The project still had `rootDirectory: null` from prior CLI deployments of the website folder alone. Git supplied the complete repository, so Vercel missed `website/vercel.json`, produced zero functions/output, and assigned the empty deployment to the production domains.

Evidence: deployment `dpl_89LWGznCXu4KHsQn2KL2pw55NEuC` references that exact commit; its build configuration was empty and its output array had zero entries. Both `/` and `/artist/_aaibelll__/` repeatedly returned Vercel `404 NOT_FOUND`. This was a deployment-root error, not a lost Supabase catalog or a creator import failure.

Immediate recovery rolled back to the preceding working deployment, `dpl_8J21A6Spky5RqmX9LCRPZRabvQRR`, which contained the expected website configuration and seven functions. The same public requests then returned 200 and Kimi rendered the working Home page.

The project Root Directory is now `website`, with existing outside-root source support retained. The repository-root Vercel configuration now explicitly fails installation/build with an actionable error, so an accidental root reset cannot silently publish an empty site. CLI deployment instructions start from the repository root. The browser/mobile catalog remains in the existing Supabase project.

Regression coverage invokes the actual root install/build commands and requires them to fail before deployment. Release verification must also check live routes, static assets and the rendered browser; Vercel `READY` alone is insufficient.

The first corrected-root Git build exposed a second standalone-to-monorepo mismatch: the old `website/.vercelignore` allowlist was applied to repository-relative paths and excluded `website/package.json`. npm then found the mobile package in the parent directory and attempted its native postinstall. Production stayed on the restored deployment. The upload allowlist now lives at the repository root, explicitly includes `website/` build inputs and the root safety guard, and excludes mobile dependencies, private state and local credentials. A regression applies the actual ignore rules to representative Git deployment paths.
