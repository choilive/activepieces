<!--
CLEAN-ROOM PROVENANCE. Everything under src/app/oss-ee/ is written fresh, without using Activepieces Enterprise code.

Licensed (never read) paths:  packages/server/api/src/app/ee/**   and   packages/ee/**
Do NOT open, cat, grep the contents of, or `git show` / `git log -p` any file under those paths, and never copy from them.
You MAY list their file and directory names, and read import lines in MIT files that reference them
(only to learn which symbol an MIT file uses).

Valid specification sources (all MIT):
  - packages/core/shared/**            types and schemas = the API contract
  - packages/web/**                    the frontend that calls these endpoints
  - packages/server/api/test/**        integration + unit tests = behaviour spec (ignore the ee/ files they import)
  - .agents/features/*.md, docs/**
  - all other server code outside the licensed paths, incl. CE migrations in src/app/database/**
  - a local database schema produced by running the migrations (table/column facts only)

Paper trail: write oss-ee/specs/<feature>.md from SPEC_TEMPLATE.md and commit it BEFORE any implementation code.
-->

# oss-ee

Clean-room implementations of features that used to live only in the licensed `src/app/ee/` and `packages/ee/` directories. Those directories (and `ee-loader.ts`) have been removed from this fork. Every `AP_EDITION` value (`ce`, `ee`, `cloud`) registers these modules and runs as Community.

## Layout

| Path | Purpose |
| --- | --- |
| `oss-ee.module.ts` | Ordered feature list + `ossEe.register({ app })`, called unconditionally from `app.ts`. |
| `oss-ee-entities.ts` | All clean-room `EntitySchema`s, registered by `getEntities()` in every edition. |
| `oss-ee-core.ts` | Cross-cutting setup (flag hooks, resume page theme). |
| `<feature>/<feature>.feature.ts` | The feature's `register({ app })` (modules, hooks, job handlers). |
| `<feature>/<feature>.entities.ts` | The feature's entity schemas. |
| `authorization/` | Feature gate, platform-admin and team-project guards. |
| `platform/` | `platform_plan` entity and the fixed Community plan. |
| `helper/email`, `helper/appearance` | SMTP email service, branding/theme. |
| `flags/` | Flag hooks served in Community. |
| `specs/` | One spec per feature (see `SPEC_TEMPLATE.md`). |
| `FEATURES.md` | Per-feature map (plan flag, extension points). The licensed code is gone, so the importer lists are historical. |
| `specs/migrations.md` | Provenance and verification of the clean-room replacements for the EE migrations (`database/migration/postgres/legacy-ee/`). |
| `specs/_route-coverage.md` | Web and worker routes compared with the routes the API registers. |

## Two-team process

1. Spec team: for each feature an author writes `specs/<feature>.md` from `SPEC_TEMPLATE.md` and commits it before any
   implementation exists. Spec authors read only the MIT sources listed above (never the licensed paths).
2. Implementation team: a different implementer builds the feature from that spec only, plus shared types
   (`packages/core/shared`), Community code, and the foundation infrastructure in this folder. Implementers do not
   consult the licensed paths either; if the spec is silent they record the assumption in section 7 of the spec.
Git history must show the spec commit before the implementation commits.

## Adding a feature

Every feature already has a stub pair. Edit only your own `<feature>/` folder.
Registries never need editing, so parallel features do not conflict.

Inspect a table schema (facts only) by running the migrations on a scratch PGlite and querying `information_schema`:

```ts
// packages/server/api/tmp/introspect.ts (git-ignored); run with tsx --tsconfig tsconfig.app.json
import { databaseConnection } from '../src/app/database/database-connection'
const ds = databaseConnection()
await ds.initialize(); await ds.runMigrations()
console.log(await ds.query(`select column_name, udt_name, is_nullable, column_default from information_schema.columns where table_name = $1`, ['platform_plan']))
```
with `AP_DB_TYPE=PGLITE AP_ENVIRONMENT=dev AP_EDITION=ce AP_CONFIG_PATH=<project>/tmp/pg AP_ENCRYPTION_KEY=<32 chars> AP_JWT_SECRET=x`.
