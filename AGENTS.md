# Jewellery Catalogue: agent notes

## Goal

Make it easier to organise and keep track of jewellery designs and the materials that go into them for an Etsy shop, and keep a catalogue of everything listed there.

Use this goal to judge and prioritise work: favour changes that serve it, and question tasks that don't.

Product overview, architecture rationale and CI summary live in [README.md](README.md). This
file covers what you need to change the code safely.

## Stack

UI work: read [DESIGN.md](DESIGN.md) first.

- **Monorepo:** Bun workspaces. `packages/web`, `packages/api`, `packages/types` (shared
  interfaces and Zod form schemas, imported as `@jewellery-catalogue/types`) and
  `packages/etsy-mock` (stateful fake of the Etsy v3 API for local dev and e2e). `bun.lock`
  is checked in. `packageManager` pins Bun to `1.4.4` and CI reads it from there.
- **api:** Hono 4 on the Bun runtime. `createApp` and `APIError` come from
  `@imapps/api-utils/hono`. The DI container, `MongoDbConnection`, `ObjectStoreConnection`,
  `ConfigService` and `Logger` come from `@imapps/api-utils`. MongoDB native driver 6 (the
  connection is api-utils', so driver upgrades go through that package first). Images live in
  an S3-compatible object store (RustFS), reached through api-utils' `ObjectStoreConnection`.
- **web:** React 19, Vite+ 1.6 (Vite 8), Tailwind 4, Radix/shadcn (`src/components/ui`), TanStack Query,
  React Router 7, react-hook-form + Zod, tiptap rich text, lucide-react 1.x. PWA via
  `vite-plugin-pwa` injectManifest (`src/sw.ts`). `useAuth` comes from `@imapps/web-utils`.
- **Tooling:** Vite+ (`vp check`: Oxfmt + Oxlint with the shared `@imapps/oxc-config` presets,
  configured in the root `vite.config.ts`). Preset rules report as warnings and `typeCheck` is off
  until the existing warnings and type errors are fixed. Git hooks live in `.vite-hooks`
  (pre-commit `vp staged`, pre-push fallow-audit). TypeScript 7 (`strict: false`,
  `types: ["bun"]` in the root tsconfig), semantic-release.

## API layout (`packages/api/src`)

- `routes/index.ts` holds the route list. Every route is under `/api/*` and all except
  `/api/health` and the Etsy OAuth callback go through `authenticate`. The resource groups are
  `designs`, `materials`, `drafts`, `goals`, `tasks`, `user-settings`, `images`/`image/:name`
  (`authenticateImageRequest` also accepts a token in the query string) and `etsy/*`. Design
  Etsy actions live under `/api/designs/:id/etsy-*`.
- `middleware/auth.ts` verifies the bearer token against the Kivo auth service
  (`AUTH_URL/verify`) and sets `userId` on the context. Every repository query is scoped by
  `userId`.
- `handlers/<Resource>` are the HTTP edge. `domain/` holds the services and repository
  interfaces, and `infrastructure/` the Mongo, bucket and OpenRouter implementations.
  `dependencies/` wires the container (`DependencyToken`).
- **Domain services:** Design, Material, Draft, Goal, Task, UserSettings, Image. The Etsy
  cluster is `EtsyConnectionService` (OAuth, `EtsyOAuthStateStore`), `EtsyClient`,
  `EtsyPushService`, `EtsyReconcileService`, `EtsyStatusService` and `EtsyListingCopyService`
  (AI title/description/tags via `OpenRouterVisionClient`). Only `Etsy*` code talks to Etsy.
- Done tasks are purged 30 days after completion by a daily interval in `index.ts`.
- **Logging.** The API logs JSON lines to stdout with the `@imapps/api-utils` `Logger`; on
  foundry promtail ships container stdout to Loki (Grafana at grafana.imapps.uk, 30-day
  retention). The web app's `utils/logger` batches `info`/`warn`/`error` lines (20 per POST,
  5 s delay, flushed with `keepalive` when the page is hidden) to the authenticated
  `POST /api/logs` (`handlers/Log`), which writes them with `source: 'frontend'`, `userId` and
  `userAgent`. Uncaught errors, unhandled rejections and failed `makeRequest` calls (except
  401s) are logged automatically. Both sides cap a user at 120 lines a minute. Lines logged
  before login are dropped. The `Logger` nests context in a `meta` array, which plain `| json`
  skips, so extract it by path:
  `{container=~".*jewellerycatalogueapi.*"} | json source="meta[0].source", userId="meta[0].userId" | source="frontend"`.

## Env (`packages/api/.env`, template `packages/api/.env.example`)

`PORT`, `AUTH_URL`, `CONNECTION_URI`, `DATABASE_NAME`, `BUCKET_NAME`, `BUCKET_ACCESS_KEY`,
`BUCKET_SECRET_KEY`, `BUCKET_ENDPOINT`, `ETSY_API_KEY`, `ETSY_SHARED_SECRET`,
`ETSY_REDIRECT_URI` and `WEB_APP_URL` are required. `OPENROUTER_API_KEY` and `LLM_MODEL` are optional:
without `OPENROUTER_API_KEY` the "Generate with AI" action reports that it isn't configured.
`ETSY_MOCK_URL` is optional and local-only: when set, `EtsyClient` talks to the mock
(`bun start:etsy-mock`, port 3010) instead of Etsy. `ETSY_API_KEY`/`ETSY_SHARED_SECRET` can
then be any non-empty values.

## Commands

```bash
bun lint                                              # vp check (format + lint)
bun --filter @jewellery-catalogue/api test            # API unit tests (bun:test)
bun --filter @jewellery-catalogue/etsy-mock test      # Etsy mock unit tests
RUN_INTEGRATION_TESTS=1 bun --filter @jewellery-catalogue/api test integration  # needs Mongo on :27018 (docker-compose.test.yml)
bun --filter @jewellery-catalogue/web build
cd packages/web && bun pw:e2e                         # Playwright: functional + visual
```

Gotchas:
- Root `bun tsc --noEmit` checks nothing because the root tsconfig has `files: []`. Use
  `bunx tsc -p packages/api --noEmit` (and the equivalent for `packages/types`). Web has
  pre-existing project-reference errors (TS6305) under `tsc -p`.
- Clones made before the Vite+ move have `core.hooksPath=.husky/_`, so `vp config` skips hook
  setup. Run `git config core.hooksPath .vite-hooks/_` once.
- Web vitest: `flattenTaxonomyNodes` and `getSuggestedPrice` tests import `bun:test`, so they
  fail under vitest. CI does not run web unit tests.

## E2E (`packages/web/tests/e2e`)

- When no remote target is set, `global-setup.ts` starts a mock Kivo auth server on :3008.
  The `authenticatedPage` fixture (`fixtures/`) logs in with a mock token, and specs seed data
  through the API (`utils/api-helpers.ts`, `E2E_API_SERVICE_URL`, default :3001).
- `*.visual.spec.ts` runs under the `mobile-visual` (Pixel 7) and `desktop-visual` projects.
  Baselines are committed in `*-snapshots/`. The dev build pins the version to `localhost` so
  release bumps don't drift the baselines.
- `@smoke` runs post-deploy against production (`E2E_BASE_URL`, no mock auth). Only tag
  read-only specs that need no seeded data.

## Etsy mock (`packages/etsy-mock`)

- Connecting through the app opens the mock's consent page. Pick an existing shop or create
  one from a scenario: `established`, `empty`, `no-shop`, `two-shipping-profiles`.
- http://localhost:3010/ is a dashboard for seller actions (publish, sell, expire tokens,
  inject a failure).
- `/__mock/*` is the JSON control API used by e2e (`tests/e2e/utils/etsy-mock.ts`).
- State is in memory and is lost on restart.
- The mock models only what `EtsyClient` calls. When `EtsyClient` gains a call, add it to the
  mock in the same PR.
- Order sync runs on `ETSY_ORDER_SYNC_INTERVAL_MS`, so a sale from the dashboard shows up in
  the app on the next tick or after an API restart.

## Deploy

Merging to `main` runs `ci-cd.yml`: checks, semantic-release, then the root `Dockerfile.api`
and `Dockerfile.web` images are built by `.github/workflows-utils` (a submodule; the root
`vite.config.ts` ignores it). Dokploy webhooks then deploy to
https://jewellery-catalogue.imapps.uk.

## Analytics test traffic

Umami records every session, so agent and test traffic must be told apart from Mari's. Every event and
identify carries `actor` (`utils/analytics/actor.ts`): `human` by default, `claude` for an automated browser
(`navigator.webdriver`: Playwright, the agent's browser), or whatever `?actor=<name>` sets (remembered in
localStorage). Filter by `actor` in the dashboard (`https://analytics.imapps.uk`, tailnet/LAN only). Data an
agent creates in the live app (designs, materials, search text) must have `claude` in its name or text.

## Planned work

Tasks are jott cards under the `jewellery-catalogue` project (`jott task list --project
jewellery-catalogue --json`). The factory runner works cards in `todo` using `jott-config.json`.
