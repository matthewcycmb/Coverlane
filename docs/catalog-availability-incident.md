# Catalog availability repair — December 5, 2026

The website shell loaded, but `/api/catalog` returned 503 after 24.5 seconds.
The shared backend returned 503 after its 12-second database deadline. This left
search and discovery displaying loading cards or the temporary-unavailability
message. The reproduced search was `/search?q=sojun`.

## Findings

- The database held 223 creator records and 11,878 tracks at the initial sample.
  Their JSON text occupied about 12 MB. Each catalog request built another large
  binary JSON tree using `jsonb_agg` before PostgREST serialized the whole result.
- A direct aggregation measured 10,063 ms; a catalog RPC exceeded a 10-second
  statement deadline. The API's own serialization and concurrent responses added
  further pressure. Even a one-row REST read timed out during the incident.
- Provider metrics showed a load average of 14.1, about 972 MB of swap in use,
  and only 272 MB of available memory on a roughly 948 MB host. Auth and REST
  health checks failed while the database remained reachable. No blocking locks
  or database deadlocks were found.
- Replacing only `jsonb_agg` with JSON serialization improved the direct SQL
  timing, but did not immediately restore the overloaded API. Recovery was
  verified after also bounding each API response with cursor pagination.

## Deployed repair

- `sf_catalog_page` returns at most 20 creator records per database/API request,
  using the creator primary key as its cursor. It serializes JSON without building
  a binary JSON aggregate of the entire catalog. The measured first-page SQL
  execution was 55 ms; its live API response was about 2.15 MB.
- The shared backend reads those pages sequentially. Concurrent catalog requests
  in the same Edge isolate share pending work. Results and errors are discarded
  when that work settles; there is no retained catalog cache. Owner-scoped reads
  use a separate key. Failed pages never return a partial catalog.
- The health endpoint now performs a one-row database read instead of fetching
  every creator and track.
- Both new database readers remain executable only by `service_role`.
  Existing publication, ownership, media and listener rules remain in place.
  The JSON reader in the first migration remains available for the intermediate
  deployment; production reads use the paged function.

The migrations and `songify` Edge Function were deployed. No website bundle,
mobile build, paid hosting upgrade or project restart was needed. Creator data
and listener counts were not rewritten.

## Verification

- A rolled-back database regression compared every existing profile plus one
  QA fixture: 224 exact matches. It checks all pages, creator edits, removals,
  deleted profiles, the rolling 30-day listener window and service-only access.
- All 22 targeted backend/catalog/loading tests pass, including concurrent reads,
  pagination errors, cursor loops, separate owner reads and fresh subsequent
  requests. Root and website lint and TypeScript checks pass.
- The live website catalog returned 200 in 2.68 seconds, then 2.06 seconds in a
  later check. The native catalog also returned 200 in 3.78 seconds. Sojun's
  197 tracks were present. Catalog counts changed during verification as an
  independent import published another creator, demonstrating fresh reads.
- Fresh desktop and mobile-sized Chrome sessions loaded search, home and the
  Sojun profile in 2.1–3.7 seconds. No JavaScript page errors, server failures,
  permanent skeletons or horizontal overflow were observed. Analytics were
  disabled for the browser checks.
- Supabase reported Auth, REST and database healthy after the deployment.
  A subsequent metrics sample showed available memory rising to 391 MB and
  swap usage falling to about 509 MB. Swap use does not disappear immediately
  when an overloaded process recovers.

Private diagnostic logs, screenshots and database plans are under
`.data/dec5-catalog-incident/`. These point-in-time recovery checks do not imply
continuous uptime monitoring or verification of every account workflow.
