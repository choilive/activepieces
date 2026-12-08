# Spec: <feature>

Write this file as `oss-ee/specs/<feature>.md` and commit it BEFORE any implementation code.
Only MIT sources may be used (see README.md).

## 1. Feature
- Feature:
- Author (agent / feature name):
- Date:
- Base commit SHA:

## 2. Sources consulted
Every file read, with the commit SHA it was read at and one line on what it contributed.

| Path | Commit SHA | Contribution |
| --- | --- | --- |

## 3. Excluded sources
Declaration that no file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, grepped for
content, or viewed through git history. List EE symbol names seen only in import lines of MIT files.

## 4. Behavioural spec
- Endpoints: method, path, securityAccess, request/response schemas (from shared)
- Plan flag gating
- Permissions / roles
- DB tables and columns (with the source of each schema fact)
- Side effects
- Jobs
- Error codes

## 5. Tests used as spec
- Integration tests (must pass):
- Unit tests used only as behaviour hints (and how they were adapted):

## 6. Open questions and assumptions
Where the MIT sources were silent, and what was chosen.

## 7. Implementation notes (added after implementation)
Files created, where the implementation diverged from the spec, and why.
