# Release 1: season enforcement, receipts, and My Picks

This implements roadmap items 01–03. The board and entry links are public, as confirmed for this release. IDs select an entry; they don't authorize access. Scores and Prop Bets remain separate, with no overall champion or prize changes.

## Season launch

`src/data/seasons.ts` is the season lookup. It reads the existing team and question definitions, supplies the available years, and holds the approved entry windows and legacy result review list. All entry windows are currently `null`, so the home page links to the archive and valid submissions receive HTTP 409. No next-season matchup, schedule, or questions were invented.

Before opening a season:

1. Confirm its teams, questions, option weights, tiebreakers, and question-set version. Add its definitions in `formdata.ts` and its approved window in `seasonApprovals` in `seasons.ts`.
2. Use ISO timestamps with an explicit offset or `Z`. The server accepts entries at opening time and rejects them at lock time. A missing or invalid window stays closed.
3. Set `HOST_ADMIN_TOKEN` (16+ characters, e.g. `openssl rand -hex 24`) per branch in the Amplify console and redeploy (see the README's Deploying section). The results write route (`PATCH /api/winningentry/update/[year]`) requires it in the `x-host-token` header and refuses every request when it's unset. The host enters it once on `/admin-live`; it's kept in that device's local storage. To confirm the deployed token without writing anything, send the PATCH with the token and an empty `{}` body: `400` means the token was accepted, `401` means it wasn't. Don't test-save from `/admin-live` on production; it rewrites that season's results row. Concurrent edits by two hosts are still last-write-wins.
4. Rehearse against disposable DynamoDB with synthetic names. The browser harness opens a season only in a temporary source copy; the deployed application has no test-season environment bypass.

The POST body is `{ year: number, entry: <legacy shape> }`. Validation failures return 400 plus field errors; closed windows return 409; successful writes return 201 with `{ success: true, entryId, year }`. Failed or uncertain saves return an error and leave the form filled. The entry's numeric key, `yearKey`, and nested `entry` structure remain compatible with existing rows. Conditional creates retry key collisions at most five times. Network retry deduplication remains item 04; don't treat a failed response as proof that no row was saved.

## Archive results and settlement

Some archive results still need host review, and the affected years haven't been identified. All unreviewed legacy categories therefore display Pending. Predictions remain visible. No historical records were rewritten. Synthetic fixtures cover every configured year, but they don't establish the correctness of live historical results.

After reviewing a legacy category, add it to that season's `reviewedCategories` in `seasonApprovals`, keeping `entryWindow: null`. Category keys are:

- `score:Quarter 1`, `score:Quarter 2`, `score:Quarter 3`, `score:Final`
- `tiebreaker:Quarter 1`, `tiebreaker:Quarter 2`, `tiebreaker:Quarter 3`
- `yards:<configured team name>`
- `anthem`
- `prop:<question index>`, starting at 1; question 0 is anthem

New seasons require explicit settlement markers on the winning row, alongside `entry`:

```json
{
  "id": "7",
  "entry": {},
  "settled": {
    "score:Quarter 1": true,
    "tiebreaker:Quarter 1": true,
    "prop:1": false
  }
}
```

This is a shape example, not a result to seed. An explicit marker map overrides the legacy review list, including `false` corrections. A marker alone can't settle missing or malformed values. Rows named `BLANK_WINNING_ENTRY...` stay pending unless they have explicit markers. Publishing markers from the host UI belongs to item 05.

Quarter winners use combined absolute score distance, then the configured tiebreaker among the closest entries. Final medals use the three lowest distinct distances, including ties. Yardage and anthem use separate absolute differences. Props use exact configured choices and their configured weights, never weights supplied in stored answers. Zero is valid. Missing predictions cannot win.

## Reads and selection

The dashboard fetches entries and results once per year selection and passes the same normalized snapshot to both tables and My Picks. Year changes abort previous requests and remount season-specific state. Missing result rows return JSON `null`; database failures return 503 and show Retry. Entry scans follow all pages, including filtered pages with no matching rows. These reads use `no-store`; tab switches and entry selection don't trigger another scan.

Receipt links use `/big_board?year=YYYY&entry=ID`. An explicit ID takes precedence over a device-local pin. Pins are stored under `johnson:my-picks:YYYY`. Clearing selection leaves an explicit empty `entry` query parameter, so reloading doesn't silently restore the pin. Invalid links show a usable board and an explanation.

## Verification

Use Node 22, matching CI and Amplify:

```sh
npm ci
npm test
npm run lint:check
npm run type-check
npm run build
```

Verification completed on Node 20.19.5:

| Check | Result |
| --- | --- |
| Clean `npm ci` | Passed |
| `npm test` | 32 passed |
| `npm run test:dynamo` | 1 local DynamoDB integration test passed |
| `npm run test:browser` | 8 passed at 360 × 800 in Chrome |
| `npm run type-check` | Passed |
| `npm run lint:check` | 0 errors, 42 existing warnings |
| `npm run build` | Passed, including the App Router search-parameter boundary |

The browser rehearsal saved a synthetic entry through the actual entry route into local DynamoDB, followed its receipt link, and reloaded My Picks. It also covered duplicate names, device pins, stale links, delayed prior-year responses, missing results, failed reads with retry, retained form values after failed saves, blocked local storage, keyboard focus, 44 px primary controls, and horizontal overflow at 360 px. Screenshots were inspected after the receipt layout fix. This doesn't replace a screen-reader review or a check of the deployed access boundary.

The starting checkout was `670ad50`. Baseline type checking and production build passed. Baseline lint failed before inspecting files with `TypeError: Converting circular structure to JSON` in the old Next ESLint compatibility loader. The config now uses Next's flat configuration and excludes generated build output. Existing compiler diagnostics in legacy utility/theme files remain warnings; new code uses the default error rules. The build needs access to Google Fonts for DM Sans, Shantell Sans and Londrina Solid.

Run the disposable database and browser rehearsal:

```sh
docker run --rm -d --name johnson-release1-dynamo \
  -p 127.0.0.1:8765:8000 amazon/dynamodb-local \
  -jar DynamoDBLocal.jar -inMemory -sharedDb
TEST_DYNAMO_ENDPOINT=http://127.0.0.1:8765 npm run test:dynamo
npx playwright install chromium
TEST_DYNAMO_ENDPOINT=http://127.0.0.1:8765 npm run test:browser
docker stop johnson-release1-dynamo
```

For an installed Chrome, set `PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome`. The integration test creates and removes a uniquely named local table. The browser harness uses local `SuperBowlEntries` and `WinningEntry` tables and fake names; only run it against the disposable container. Screenshots and failed-test traces go to ignored `test-results/`.

No production deployment, access-control verification, or live-data migration was performed. Before deploying a visual rollback, retain the server-side season validation, conditional creates, and read-error handling.
