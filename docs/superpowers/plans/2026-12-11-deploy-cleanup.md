# Build & Deploy Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give staging its own DynamoDB tables, stop broken commits from deploying, move to Node 22, cut CI to one workflow, and remove the SST/Serverless leftovers from the repo and the AWS account, without raising the ~$24/year bill.

**Architecture:** Amplify Hosting (app `d1q9esmhgzinhg`, us-west-1) keeps auto-deploying `main` → `johnsonfamilysuperbowl.com` and `stage` → `stage.johnsonfamilysuperbowl.com`. Per-branch Amplify env vars choose the tables and the host token. A build script copies them into `.env.production`, because Amplify console variables don't reach the Next.js server runtime otherwise. The same script fails the build if a non-`main` branch would use the production tables.

**Tech Stack:** Next.js 16, Node 22, AWS Amplify Hosting (WEB_COMPUTE), DynamoDB (on-demand), GitHub Actions, AWS CLI v2.

**Spec:** the deploy review in the 2026-12-11 Claude Code session, summarized here because it was never saved as a file:
1. Stage shares the production tables: names are hardcoded in `src/data/index.ts:9-10`, and both branches use the same compute role.
2. Amplify deploys without running tests.
3. Node 20 has been end-of-life since 2026-04-30; Amplify and CI both use it.
4. `HOST_ADMIN_TOKEN` isn't set on any branch.
5. Four overlapping workflows (~750 lines) → one CI workflow plus Dependabot.
6. SST and Serverless leftovers in AWS. Never run `sst remove`: its saved state may claim the domain's DNS records.
7. Migration-era clutter in the repo → a short README deploy section.
8. (Audit finding 3) `scripts/create-blank-winning-entry-2026.js` and its route `POST /api/winningentry/new/[year]` replace a results row's whole `entry`, so running the script after a game wipes that season's results. Neither is needed: the board shows Pending without a row, and `/admin-live` creates the row on first save.
9. (Audit finding 9) `.github/README.md` documents the deleted workflows; `TODO.md` lists work that's done or obsolete.

## Global Constraints

- Production table names stay `SuperBowlEntries` (key `id`, type N) and `WinningEntry` (key `id`, type S), region `us-west-1`.
- Stage table names: `SuperBowlEntries-stage` (key `id`, type N) and `WinningEntry-stage` (key `id`, type S), billing `PAY_PER_REQUEST`. The production `SuperBowlEntries` GSI isn't copied; the code only scans.
- Node major version: 22, everywhere (Amplify build, CI).
- Secrets (`HOST_ADMIN_TOKEN` values) never pass through Claude or a log. Alex enters them in the Amplify console. Scripts never print variable values.
- Read-only AWS calls are fine. Every create, update or delete in AWS (Tasks 5, 6, 8, 9) runs only after Alex confirms the exact command list in that session.
- Never run `sst remove`. Never delete or modify: the `superbowlentries2023` bucket, CloudFront distribution `E18VGH57ZY1AWX` (`api-weather-forecast`), the Amplify app `california-speed`, hosted zone `Z19Z6I7HI77AT5`, the `AmplifySSRLogging*` role/policy, or the two production tables.
- PR descriptions follow `~/.claude-personal/CLAUDE.md` (three things, linked runs).

## Review Focus

1. **A stage build with table vars missing, empty, misspelled or set to the production names.** Expect: the build fails before `npm run build`, with a message naming the variable. Tests in Task 2.
2. **Only one of the two table vars set on stage.** Expect: the build fails (writing to `SuperBowlEntries-stage` while reading results from production `WinningEntry` is the worst kind of half-safe). Test in Task 2.
3. **Secret leakage into Amplify build logs.** Expect: the script's stdout/stderr never contain a variable's value. Test in Task 2.
4. **A token containing characters that break dotenv parsing (`#`, quotes, spaces, newline).** Expect: the build fails instead of the server getting a truncated token and rejecting every save on game night. Test in Task 2.
5. **Running the script twice (re-run build, local rehearsal).** Expect: one line per variable, not duplicates. Test in Task 2.

---

## Order

Tasks 1–4 are code-only commits on `stage`; nothing is pushed until Task 7. Pushing before Tasks 5–6 is safe either way: the Task 2 check fails the stage build instead of letting it reach production data. Task 8 is independent and can run any time after Task 7.

## File map

| File | Change | Responsibility |
|---|---|---|
| `src/data/index.ts` | modify | Table names come from `tableNames()` |
| `tests/tables.test.ts` | create | `tableNames` defaults and overrides |
| `scripts/write-runtime-env.sh` | create | Validate branch env, write `.env.production` |
| `tests/runtime-env.test.ts` | create | Runs the script under each branch scenario |
| `amplify.yml` | modify | Node 22, run the script, `npm test`, build |
| `.github/workflows/ci.yml` | replace | The only workflow |
| `.github/workflows/{amplify-deploy,deploy,security}.yml` | delete | Redundant |
| `.github/dependabot.yml` | create | Weekly dependency PRs |
| `.github/README.md` | delete | Documents the deleted workflows |
| `scripts/create-blank-winning-entry-2026.js`, `scripts/README.md`, `src/app/api/winningentry/new/[year]/route.ts` | delete | Obsolete full-replace write path |
| `tests/results.test.ts` | modify | Drop the `/new` route assertions |
| `TODO.md` | delete | Stale |
| `README.md` | modify | Deploy section |
| `docs/release-1.md` | modify | Node 22; corrected prod verification |
| Repo clutter (Task 4 list) | delete | — |

---

### Task 1: Table names from the environment

**Files:**
- Modify: `src/data/index.ts:8-10` and every use of `SUPERBOWL_ENTRIES_TABLE` / `WINNING_ENTRY_TABLE` in that file
- Test: `tests/tables.test.ts`

**Interfaces:**
- Produces: `export function tableNames(env?: Record<string, string | undefined>): { entries: string; results: string }`. Reads `SUPERBOWL_ENTRIES_TABLE` and `WINNING_ENTRY_TABLE`. A missing or empty value falls back to `SuperBowlEntries` / `WinningEntry`. Default argument is `process.env`.

- [ ] **Step 1: Write the failing test**

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tableNames } from '../src/data/index';

test('table names default to production and honor non-empty overrides', () => {
    assert.deepEqual(tableNames({}), { entries: 'SuperBowlEntries', results: 'WinningEntry' });
    assert.deepEqual(tableNames({ SUPERBOWL_ENTRIES_TABLE: '', WINNING_ENTRY_TABLE: '' }), { entries: 'SuperBowlEntries', results: 'WinningEntry' });
    assert.deepEqual(
        tableNames({ SUPERBOWL_ENTRIES_TABLE: 'SuperBowlEntries-stage', WINNING_ENTRY_TABLE: 'WinningEntry-stage' }),
        { entries: 'SuperBowlEntries-stage', results: 'WinningEntry-stage' },
    );
});
```

- [ ] **Step 2: Run it.** `npx tsx --test tests/tables.test.ts` → FAIL, `tableNames` is not exported.
- [ ] **Step 3: Implement `tableNames` in `src/data/index.ts`.** Replace the two constants and resolve the names inside each `apiCalls` method (call `tableNames()` per call, not at module load, so tests and env changes apply without re-importing).
- [ ] **Step 4: Run** `npm test` → all pass (40 existing + 1). Run `npx tsc --noEmit` → no output.
- [ ] **Step 5: Commit** `feat: read DynamoDB table names from the environment`.

---

### Task 2: Runtime env script and Amplify build

**Files:**
- Create: `scripts/write-runtime-env.sh`
- Test: `tests/runtime-env.test.ts`
- Modify: `amplify.yml`

**Interfaces:**
- Produces: `bash scripts/write-runtime-env.sh [output-path]`, default output `.env.production`. Reads `AWS_BRANCH`, `HOST_ADMIN_TOKEN`, `SUPERBOWL_ENTRIES_TABLE`, `WINNING_ENTRY_TABLE`. Exit 0 = file written. Exit 1 = message on stderr naming the variable, file not written.

Rules, in order:
1. `AWS_BRANCH` unset or empty → exit 1.
2. If `HOST_ADMIN_TOKEN` is set and non-empty, it must match `^[A-Za-z0-9_-]{16,}$` → else exit 1. Unset is allowed (the routes then return 503, which is the documented safe state).
3. `AWS_BRANCH` ≠ `main`: both table vars must be non-empty, and neither may equal `SuperBowlEntries` or `WinningEntry` → else exit 1.
4. Write the file (truncate, don't append), one `NAME=value` line per non-empty variable among the three. Print only the names written, e.g. `wrote .env.production: HOST_ADMIN_TOKEN SUPERBOWL_ENTRIES_TABLE`.

- [ ] **Step 1: Write the failing tests** (one `test()` per case; helper runs the script with `spawnSync('bash', [script, out], { env: { PATH: process.env.PATH, ...vars } })` into a `mkdtemp` dir).

| Test name | env | expect |
|---|---|---|
| `main with token writes token only` | `AWS_BRANCH=main`, token `a`×24 | exit 0; file is exactly `HOST_ADMIN_TOKEN=aaaa…\n` |
| `stage with stage tables writes all three` | `stage`, token, both `*-stage` | exit 0; three lines |
| `stage without table vars fails` | `stage`, token | exit 1; file absent |
| `stage with empty table vars fails` | `stage`, both `''` | exit 1 |
| `stage with production table names fails` | `stage`, `SuperBowlEntries`, `WinningEntry-stage` | exit 1; stderr contains `SUPERBOWL_ENTRIES_TABLE` |
| `stage with one table var fails` | `stage`, only `SUPERBOWL_ENTRIES_TABLE=SuperBowlEntries-stage` | exit 1; stderr contains `WINNING_ENTRY_TABLE` |
| `missing AWS_BRANCH fails` | token only | exit 1 |
| `unsafe token characters fail` | `main`, token `abcdefghijklmnop#x`, then `abcdefghijklmnop x`, then `short` | exit 1 each |
| `values never appear in output` | `stage`, token `s3cretTOKENvalue0123`, stage tables | `stdout + stderr` doesn't include `s3cretTOKENvalue0123` |
| `rerun truncates` | run `main` case twice into the same path | file has one line |

- [ ] **Step 2: Run** `npx tsx --test tests/runtime-env.test.ts` → FAIL (script missing).
- [ ] **Step 3: Implement `scripts/write-runtime-env.sh`** (`#!/usr/bin/env bash`, `set -euo pipefail`; write to a temp file, `mv` on success, so a failed run leaves no file).
- [ ] **Step 4: Run** `npm test` → all pass.
- [ ] **Step 5: Update `amplify.yml`.** preBuild: `nvm install 22`, `nvm use 22`, `npm ci`. build: `bash scripts/write-runtime-env.sh`, `npm test`, `npm run build`. Remove the `echo "HOST_ADMIN_TOKEN=..."` line added in `9b738da`.
- [ ] **Step 6: Verify locally under Node 22:** `node --version` → `v22.*`; `npm test && npm run build` → pass.
- [ ] **Step 7: Commit** `feat: per-branch runtime env with a stage safety check; Node 22 and tests in Amplify build`.

---

### Task 3: One CI workflow plus Dependabot

**Files:**
- Replace: `.github/workflows/ci.yml`
- Delete: `.github/workflows/amplify-deploy.yml`, `.github/workflows/deploy.yml`, `.github/workflows/security.yml`, `.github/README.md` (287 lines describing those workflows)
- Create: `.github/dependabot.yml`

- [ ] **Step 1: Write `.github/workflows/ci.yml`:**

```yaml
name: CI
on:
  push:
    branches: [main, stage]
  pull_request:
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint:check
      - run: npm run type-check
      - run: npm test
      - run: npm run build
```

- [ ] **Step 2: Write `.github/dependabot.yml`:** `version: 2`; ecosystem `npm` at `/`, weekly, `open-pull-requests-limit: 5`, one group `minor-and-patch` covering `update-types: [minor, patch]`; ecosystem `github-actions` at `/`, weekly.
- [ ] **Step 3: Delete the three other workflows and `.github/README.md`.**
- [ ] **Step 4: Verify:** `python3 -c "import yaml,glob; [yaml.safe_load(open(f)) for f in glob.glob('.github/**/*.yml', recursive=True)]"` → no error; `ls .github` → `dependabot.yml workflows`; `ls .github/workflows` → `ci.yml` only; `grep -rn "amplify-deploy\|security.yml\|deploy.yml" README.md docs` → no hits (fix any badge or link it finds).
- [ ] **Step 5: Commit** `ci: replace four workflows with one check job and Dependabot`.

---

### Task 4: Remove migration clutter, write the deploy section

**Files:**
- Delete: `sst.config.ts`, `sst-env.d.ts`, `amplify-setup.sh`, `fix-amplify-domain-conflict.sh`, `fix-amplify-domain-role.sh`, `verify-migration.sh`, `migration-plan.md`, `post-migration-checklist.md`, `deployment-guide.md`, `aws-iam-policy.json`, `scripts/create-blank-winning-entry-2026.js`, `scripts/README.md`, `src/app/api/winningentry/new/[year]/route.ts`, `TODO.md`
- Modify: `package.json` (remove `amplify:setup`, `amplify:preview`, `create-blank-winning-entry`, `create-blank-winning-entry:json`), `tests/results.test.ts`, `README.md`, `docs/release-1.md`, plus whatever Step 2 finds
- Local only: `rm -rf .sst .open-next` (both gitignored)

- [ ] **Step 1: Check `TODO.md` for anything still open.** List any unchecked item that still applies to the current code (most are done or refer to deleted files) and show the list to Alex; he decides whether each becomes a GitHub issue. Don't create issues without his OK.
- [ ] **Step 2: Delete the files.** In `tests/results.test.ts`, remove the `POST` import and its two assertions from the host-token test; the `PATCH` and `requireHost` assertions stay. `src/data/host-auth.ts` keeps its one caller (the PATCH route).
- [ ] **Step 3: Find dangling references:** `git grep -nE "sst|amplify-setup|fix-amplify|verify-migration|migration-plan|post-migration|deployment-guide|aws-iam-policy|create-blank|winningentry/new|TODO.md|\.github/README"`. Expected remaining hits: none outside `docs/superpowers/plans/`. Fix `tsconfig.json`, `eslint.config.mjs` or docs if they reference any of them.
- [ ] **Step 4: README "Deploying" section** (replace the existing deploy/migration content; ≤ 20 lines), covering exactly:
  - push `stage` → `https://stage.johnsonfamilysuperbowl.com` (stage tables); merge to `main` → `https://johnsonfamilysuperbowl.com`;
  - the Amplify build runs `npm test` and refuses to build stage against the production tables;
  - a per-branch env var table: `main` = `HOST_ADMIN_TOKEN`; `stage` = `HOST_ADMIN_TOKEN` (a different value), `SUPERBOWL_ENTRIES_TABLE=SuperBowlEntries-stage`, `WINNING_ENTRY_TABLE=WinningEntry-stage`. The token is generated with `openssl rand -hex 24` and set in the Amplify console;
  - local rehearsal: the DynamoDB Local + Playwright commands from `docs/release-1.md`;
  - "Never run `sst remove`; SST is gone and its state may still claim the domain's DNS."
- [ ] **Step 5: `docs/release-1.md`:** "Use Node 20" → "Use Node 22". In setup step 3, "Both winning-entry write routes" → "The results write route (`PATCH /api/winningentry/update/[year]`)", and drop the blank-entry script mention. In setup step 3, replace "Confirm a save from `/admin-live` works on the deployed site" with the no-write check from Task 9, Step 4.
- [ ] **Step 6: Verify:** `npx tsc --noEmit`, `npm run lint:check` (0 errors; the `sst-env.d.ts` warning is gone), `npm test`, `npm run build` → all pass, and the build's route table no longer lists `/api/winningentry/new/[year]`.
- [ ] **Step 7: Commit** `chore: remove SST, migration and blank-entry leftovers; document deploys`.

---

### Task 5 (AWS, with Alex): Stage tables and role access

Run only after Alex confirms. Region `us-west-1` throughout.

- [ ] **Step 1: Create the tables:**

```sh
aws dynamodb create-table --region us-west-1 --table-name SuperBowlEntries-stage \
  --attribute-definitions AttributeName=id,AttributeType=N --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST
aws dynamodb create-table --region us-west-1 --table-name WinningEntry-stage \
  --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST
aws dynamodb wait table-exists --region us-west-1 --table-name SuperBowlEntries-stage
aws dynamodb wait table-exists --region us-west-1 --table-name WinningEntry-stage
```

- [ ] **Step 2: Seed stage results with a copy of the 2026 row** so `/admin-live` on stage has real-shaped data to load: `get-item` `WinningEntry` key `{"id":{"S":"7"}}` → `put-item` into `WinningEntry-stage`, piping the `Item` JSON through a file in the scratchpad.
- [ ] **Step 3: Extend the inline policy.** Role `AmplifySSRLoggingRole-d790fd53-a774-43f1-91e8-69938a0a42c6`, policy `SuperBowlDBAccess`. Keep the existing actions (`GetItem, PutItem, UpdateItem, DeleteItem, Scan, Query`) and set `Resource` to the four ARNs `arn:aws:dynamodb:us-west-1:*:table/{SuperBowlEntries,WinningEntry,SuperBowlEntries-stage,WinningEntry-stage}`. Apply with `aws iam put-role-policy`.
- [ ] **Step 4: Verify:** `aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::534983912774:role/service-role/AmplifySSRLoggingRole-d790fd53-a774-43f1-91e8-69938a0a42c6 --action-names dynamodb:PutItem dynamodb:Scan --resource-arns arn:aws:dynamodb:us-west-1:534983912774:table/WinningEntry-stage arn:aws:dynamodb:us-west-1:534983912774:table/SuperBowlEntries-stage --query 'EvaluationResults[].EvalDecision'` → all `allowed`.

---

### Task 6 (Alex, Amplify console): Branch variables and Node 22

- [ ] **Step 1: App level:** delete the app-level `SUPERBOWL_ENTRIES_TABLE` and `WINNING_ENTRY_TABLE`. They hold the production names and would silently apply to any branch without overrides.
- [ ] **Step 2: Branch `stage`:** `HOST_ADMIN_TOKEN` = fresh `openssl rand -hex 24`; `SUPERBOWL_ENTRIES_TABLE=SuperBowlEntries-stage`; `WINNING_ENTRY_TABLE=WinningEntry-stage`.
- [ ] **Step 3: Branch `main`:** `HOST_ADMIN_TOKEN` = a different fresh value. Store both in the password manager.
- [ ] **Step 4: Build settings → build image / live package updates:** set Node.js to 22 if the console offers an override.
- [ ] **Step 5: Verify (Claude, read-only):** `aws amplify list-branches --app-id d1q9esmhgzinhg --region us-west-1 --query 'branches[].{b:branchName,keys:keys(environmentVariables)}'` → stage has all three keys, main has `HOST_ADMIN_TOKEN`; `aws amplify get-app ... --query 'keys(app.environmentVariables||`{}`)'` → no table keys.

---

### Task 7: Push stage and prove isolation

- [ ] **Step 1: Baseline production:** record `updatedAt` of `WinningEntry` id `7` and the `SuperBowlEntries` item count (`aws dynamodb get-item ... --query Item.updatedAt.S`, `aws dynamodb scan --select COUNT`).
- [ ] **Step 2: Push** `git push origin stage`; watch `aws amplify list-jobs --app-id d1q9esmhgzinhg --branch-name stage --region us-west-1 --max-results 1` until `SUCCEED`. In the job log, confirm Node `v22`, the `wrote .env.production: HOST_ADMIN_TOKEN SUPERBOWL_ENTRIES_TABLE WINNING_ENTRY_TABLE` line, and the `npm test` pass count.
- [ ] **Step 3: Unauthenticated checks (Claude):** `curl -s -o /dev/null -w '%{http_code}' -X PATCH https://stage.johnsonfamilysuperbowl.com/api/winningentry/update/2026 -d '{}'` → `401`; GET `/api/winningentry/2026` → the seeded row.
- [ ] **Step 4: Alex saves on stage:** open `https://stage.johnsonfamilysuperbowl.com/admin-live`, enter the stage token, uncheck one "final" box, Save Now → "Last saved".
- [ ] **Step 5: The check that matters (Claude):** `WinningEntry-stage` id `7` now has `settled` with that category `false`; production `WinningEntry` id `7` `updatedAt` and the `SuperBowlEntries` count equal the Step 1 baseline.

---

### Task 8 (AWS, with Alex): Delete SST and Serverless leftovers

Claude prints the full delete list first; Alex confirms before any delete. "us-east-1" below is the region shown as `None` by `get-bucket-location`.

- [ ] **Step 1: Serverless stack** `johnson-family-superbowl-dev` (us-west-1, 2020; no Route 53 resources). Empty its two S3 buckets (`aws cloudformation list-stack-resources ... --query "StackResourceSummaries[?ResourceType=='AWS::S3::Bucket'].PhysicalResourceId"`, then `aws s3 rm s3://<bucket> --recursive`), then `aws cloudformation delete-stack` and `wait stack-delete-complete`.
- [ ] **Step 2: SST Lambdas and their log groups** (`aws lambda delete-function`, `aws logs delete-log-group --log-group-name /aws/lambda/<name>`, ignoring missing log groups):
  - us-west-1: `johnson-family-superbowl-enhanced-aknight-MyWebDefaultFunction`, `johnson-family-superbowl-enh-aknight-MyWebImageOptimizerFunction`, `johnson-family-superbowl-aknight-MyWebRevalidationSeederFunction`
  - us-west-2: `johnson-aknight-JohnsonFamilySuperbowlDevServerFunction-bbeuunvx`
  - us-east-1: `johnson-family-superb-production-MyWebRevalidationSeederFunction`, `johnson-family-superbowl-enhance-production-MyWebDefaultFunction`, `johnson-family-superbowl--production-MyWebImageOptimizerFunction`
- [ ] **Step 3: SST tables:** us-west-1 `johnson-family-superbowl-enhanced-aknight-MyWebRevalidationTable`; us-west-2 `johnson-family-superbowl-enhanced-production-JohnsonFamilySuperbowlRevalidationTable-hkbwvdkk`; us-east-1 `johnson-family-superbowl-enhanced-production-MyWebRevalidationTable`.
- [ ] **Step 4: SST queues:** the three `...RevalidationEventsQueue...fifo` URLs from discovery (us-west-1, us-west-2, us-east-1), via `aws sqs delete-queue`.
- [ ] **Step 5: Buckets:** `johnson--production-johnsonfamilysuperbowlassetsbucket-{oomcssrc,sdoubnxz}`, `johnson-family-superbowl-enhanc-production-mywebassets-ubbodebv`, `johnson-family-superbowl-enhanced-aknight-mywebassets-chfnbmrv`, `sst-asset-{abunwfxuccoo,hoasxknrfbar,kfwuawtdwdzt,nfktxabousmf,sohvtazfzhsr}`, `sst-state-{same five suffixes}`. For each, check `get-bucket-versioning`. Unversioned: `aws s3 rb s3://<b> --force`. Versioned: delete every version and delete marker (`list-object-versions` → `delete-objects` batches of ≤1000), then `rb`. Before deleting `sst-state-*`, re-list `app/` keys and stop if any app other than `johnson-family-superbowl-enhanced` appears.
- [ ] **Step 6: SSM:** `/sst/bootstrap` and `/sst/passphrase/johnson-family-superbowl-enhanced/*` in each region where `get-parameters-by-path --path /sst --recursive` finds them.
- [ ] **Step 7: IAM roles:** `aws iam list-roles --query "Roles[?contains(RoleName,'johnson') || contains(RoleName,'Johnson')].RoleName"`. Exclude anything starting with `AmplifySSR`, and any role the remaining Lambdas still reference. For the rest: detach managed policies, delete inline policies, delete the role. Show the list to Alex before deleting.
- [ ] **Step 8: Verify:** rerun the discovery commands from Steps 2–7 → empty, apart from the exclusions in Global Constraints. `curl -s -o /dev/null -w '%{http_code}' https://johnsonfamilysuperbowl.com` → `200`, and the same for `https://stage.johnsonfamilysuperbowl.com`.

---

### Task 9: Release to main

- [ ] **Step 1: PR `stage` → `main`** using the three-part description, with links to the CI run and the stage Amplify job.
- [ ] **Step 2: Merge** once CI is green and Task 6 Step 3 is done. Watch the `main` Amplify job until `SUCCEED`; confirm `wrote .env.production: HOST_ADMIN_TOKEN` in its log.
- [ ] **Step 3: Unauthenticated checks (Claude):** GET `https://johnsonfamilysuperbowl.com/api/winningentry/2026` → `200`; PATCH with no token → `401`.
- [ ] **Step 4: Token check without writing (Alex runs it in his own terminal, not through Claude, so the token stays out of the transcript):** `read -rs T; curl -s -w ' %{http_code}\n' -X PATCH https://johnsonfamilysuperbowl.com/api/winningentry/update/2026 -H "x-host-token: $T" -d '{}'; unset T`. Expect `400` "Send results in `entry`…". That proves the token was accepted and nothing was written. **Don't** do a test save from `/admin-live` on production: it would round-trip and rewrite the 2026 archive results row.
