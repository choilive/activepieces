# Spec: clean-room replacements for the EE migrations

## Provenance

The 20 migrations that used to live in `src/app/ee/database/migrations/postgres/` were replaced by
`src/app/database/migration/postgres/legacy-ee/*.ts`. The original source was never opened, grepped, or diffed.
Only the class names and file names from the import lines in `postgres-connection.ts` were used.

## Method (black box)

1. Harness (`tmp/mig/capture.ts`, git-ignored): in-memory PGlite, runs every class from `getMigrations()` sorted by
   timestamp (as TypeORM does), one transaction each, recording rows in a `migrations` table.
   Before and after each of the 20 EE migrations it snapshots: columns (in column order), constraints
   (`pg_get_constraintdef`), indexes (`pg_indexes.indexdef`), enum and domain types, sequences, triggers, views,
   extensions, and every row of every table (`to_jsonb`). The final schema is dumped too.
   The Sqlite-to-Pglite data migration is skipped for ee/cloud, where it throws by design.
2. Originals were run under `AP_EDITION=ce`, `ee` and `cloud`. Findings:
   - CE: all 20 are no-ops (edition gated).
   - ee and cloud: identical, except `ChangeToJsonToKeepKeysOrder1685991260335`, which only acts on cloud
     (`piece_metadata.actions` and `.triggers` jsonb to json).
   - They create `flow_template`, `appsumo`, `project_member`, `referal`, `platform`, `custom_domain`, and alter
     `project_plan` / `project_usage`. No rows are seeded.
3. Each `up()` was written to reproduce the observed delta and keeps the same edition gate
   (`isNotOneOfTheseEditions([CLOUD, ENTERPRISE])`, or `[CLOUD]` for the json one). `down()` reverses it with the same gate.
   Class names, `name`, file names and list position are unchanged. The originals set no `breaking` or `release`
   (read at runtime from an instance), so neither is set here.
   The first comparison caught `ModifyBilling1694902537045` as a column rename (`name` to `flowPlanName`, column
   position preserved) rather than drop plus add. It was fixed.

## Verification

Same harness against the replacements (`AP_DB_TYPE=PGLITE AP_ENVIRONMENT=dev AP_CONFIG_PATH=tmp/pg`), for each
`AP_EDITION` in `ce ee cloud`:

```
npx tsx --tsconfig tsconfig.app.json tmp/mig/capture.ts tmp/mig/orig-$e tmp/mig/ee-names.txt   # originals (before deletion)
npx tsx --tsconfig tsconfig.app.json tmp/mig/capture.ts tmp/mig/new-$e  tmp/mig/ee-names.txt   # replacements
python3 -I tmp/mig/norm.py tmp/mig/orig-$e tmp/mig/n-orig-$e    # masks timestamps in seeded project_role rows
python3 -I tmp/mig/norm.py tmp/mig/new-$e  tmp/mig/n-new-$e
diff -r tmp/mig/n-orig-$e tmp/mig/n-new-$e
```

Result: empty diff for ce, ee and cloud. That covers the before and after snapshot of every EE migration and the
final full schema and data (22 files per edition).

Round trip (`ROUNDTRIP=1`, cloud): `down()` restores the pre-migration schema (column order aside) and re-running
`up()` restores the post-migration schema, for all 20.

## Disclosures and limits

- Equivalence is proven on an empty database (plus the seeded `project_role` rows). Behaviour on populated tables
  (for example a data conversion hidden inside a type change) cannot be observed this way. Databases that already ran
  the originals skip these classes, so only fresh databases execute the replacements.
- `down()` implementations are derived (not observed) and use temporary defaults when re-adding NOT NULL columns.
- Constraint and index names were taken from the observed schema.
- `npm run check-migrations` was not run: it needs a Postgres server and `.env.tests`, neither is available here.
  PGlite is the engine used for verification.
- ee/cloud now run as CE code but keep the gated schema so a fresh ee/cloud database matches an existing one.
