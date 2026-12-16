import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anthemSeconds, numeric } from '../src/data/entry-validation';
import { latestPeriod, normalizeSnapshot, scoreOutcome, scalarOutcome, propOutcome, propTotals } from '../src/data/scoring';
import { categoriesForSeason, getSeason, seasons } from '../src/data/seasons';
import { entryFixture, resultFixture, rowFixture, testSeason } from './fixtures';

const snapshot = (entries = [rowFixture()], results: unknown = resultFixture(), season = testSeason) => normalizeSnapshot(season, entries, results);

test('zero scores, zero yardage and exact anthem guesses can win', () => {
    const s = snapshot();
    assert.deepEqual(scoreOutcome(s, testSeason, s.entries[0], 'Final'), { distance: 0, closest: true, winner: true, rank: 1, pending: false });
    assert.equal(scoreOutcome(s, testSeason, s.entries[0], 'Quarter 1').winner, true);
    assert.equal(scalarOutcome(s, s.entries[0], 'yards:Patriots').winner, true);
    assert.equal(scalarOutcome(s, s.entries[0], 'anthem').distance, 0);
});

test('final medals use distinct score distances and retain ties', () => {
    const s = snapshot([0, 0, 1, 2, 3].map((score, i) => rowFixture(i + 1, entryFixture(testSeason, 'Duplicate name', score))));
    assert.deepEqual(s.entries.map(e => scoreOutcome(s, testSeason, e, 'Final').rank), [1, 1, 2, 3, null]);
});

test('quarter tiebreaker compares only closest scores, including zero', () => {
    const a = entryFixture(); a['Quarter 1'] = { tiebreaker: 5 };
    const b = entryFixture(); b['Quarter 1'] = { tiebreaker: 0 };
    const c = entryFixture(testSeason, 'Sample Casey', 1);
    const s = snapshot([rowFixture(1, a), rowFixture(2, b), rowFixture(3, c)]);
    assert.deepEqual(s.entries.map(e => scoreOutcome(s, testSeason, e, 'Quarter 1').winner), [false, true, false]);
});

test('unsettled tiebreaker cannot declare quarter winner', () => {
    const results = resultFixture(); results.settled['tiebreaker:Quarter 1'] = false;
    const s = snapshot(undefined, results);
    assert.equal(scoreOutcome(s, testSeason, s.entries[0], 'Quarter 1').closest, true);
    assert.equal(scoreOutcome(s, testSeason, s.entries[0], 'Quarter 1').winner, false);
});

test('missing prediction never becomes zero or wins and sparse props do not crash', () => {
    const s = snapshot([rowFixture(1, { name: 'Sample Missing', 8: { response: 'bad option' } })]);
    assert.equal(scoreOutcome(s, testSeason, s.entries[0], 'Final').rank, null);
    assert.equal(scalarOutcome(s, s.entries[0], 'anthem').winner, false);
    assert.equal(propOutcome(s, testSeason, s.entries[0], 1).status, 'Missing prediction');
    assert.equal(propTotals(s, testSeason, s.entries[0]).points, 0);
});

test('missing result record and malformed partial results stay pending', () => {
    const s = snapshot(undefined, null);
    assert.equal(scoreOutcome(s, testSeason, s.entries[0], 'Final').pending, true);
    assert.equal(propOutcome(s, testSeason, s.entries[0], 1).status, 'Pending');
    const partial = snapshot(undefined, resultFixture(testSeason, { Patriots: { Final: { score: 0 } }, 1: { response: 'not an option' } }));
    assert.equal(scoreOutcome(partial, testSeason, partial.entries[0], 'Final').pending, true);
    assert.equal(propOutcome(partial, testSeason, partial.entries[0], 1).status, 'Pending');
});

test('props use configured weights, skip anthem, and ignore stored point values', () => {
    const prediction = entryFixture(); prediction[1] = { response: { name: testSeason.questions[1].options![0].name, score: 99999 } };
    const s = snapshot([rowFixture(1, prediction)]);
    const expected = testSeason.questions.slice(1).reduce((sum, q) => sum + (q.options?.[0].score ?? 0), 0);
    assert.equal(propTotals(s, testSeason, s.entries[0]).points, expected);
    assert.equal(propOutcome(s, testSeason, s.entries[0], 0).points, 0);
    const wrong = entryFixture(); wrong[1] = { response: testSeason.questions[1].options![1].name };
    const missed = snapshot([rowFixture(2, wrong)]);
    assert.equal(propOutcome(missed, testSeason, missed.entries[0], 1).status, 'Missed');
});

test('unreviewed and blank-seeded legacy rows stay pending; per-category review enables only approved outcomes', () => {
    const legacy = getSeason(2026)!;
    const s = snapshot(undefined, { entry: entryFixture() }, legacy);
    assert.equal(s.needsReview, true);
    assert.equal(s.settled.length, 0);
    const reviewed = { ...legacy, reviewedCategories: ['score:Final' as const] };
    assert.deepEqual(snapshot(undefined, { entry: entryFixture() }, reviewed).settled, ['score:Final']);
    const seeded = entryFixture(); seeded.name = 'BLANK_WINNING_ENTRY_2026';
    assert.equal(snapshot(undefined, { entry: seeded }, reviewed).settled.length, 0);
});

test('explicit settlements override reviewed legacy categories, including host corrections to pending', () => {
    const legacy = { ...getSeason(2026)!, reviewedCategories: categoriesForSeason(testSeason) };
    const s = snapshot(undefined, { entry: entryFixture(), settled: { 'score:Final': false, 'prop:1': true } }, legacy);
    assert.deepEqual(s.settled, ['prop:1']);
});

for (const season of seasons) test(`${season.year} synthetic legacy archive preserves weighted points, exact scores and ties`, () => {
    const reviewed = { ...season, reviewedCategories: categoriesForSeason(season) };
    const row = entryFixture(season, 'Sample Archive', 7);
    const s = snapshot([rowFixture(1, row, season.year), rowFixture(2, row, season.year)], { entry: row }, reviewed);
    assert.deepEqual(s.entries.map(e => scoreOutcome(s, reviewed, e, 'Final').rank), [1, 1]);
    assert.equal(propTotals(s, reviewed, s.entries[0]).points, season.questions.slice(1).reduce((sum, q) => sum + (q.options?.[0].score ?? 0), 0));
});

test('numeric parser and anthem parser reject malformed data instead of coercing it to zero', () => {
    for (const value of ['', ' ', false, true, null, {}, 'NaN', 'Infinity', -1, Infinity, '1oops']) assert.equal(numeric(value), null);
    assert.equal(numeric('0'), 0);
    assert.equal(anthemSeconds('1:30.5'), 90.5);
    assert.equal(anthemSeconds('90.5'), 90.5);
    assert.equal(anthemSeconds('0:00'), 0);
    for (const value of ['1:60', '1:3', ':30', '1:00:00', 'bogus']) assert.equal(anthemSeconds(value), null);
});

test('malformed API shapes are errors and cross-season rows cannot leak into selection', () => {
    assert.throws(() => normalizeSnapshot(testSeason, {}, null));
    assert.throws(() => snapshot(undefined, {}));
    assert.throws(() => snapshot(undefined, { id: '6', entry: {} }));
    assert.equal(snapshot([rowFixture(1, entryFixture(), 2025)]).entries.length, 0);
});


test('fractional or unsafe score, yardage and tiebreaker values cannot create winners', () => {
    const bad = entryFixture();
    bad.Patriots = { Final: { score: Number.MAX_SAFE_INTEGER + 1 }, yards: 0.5 };
    bad['Quarter 1'] = { tiebreaker: 0.5 };
    const s = snapshot([rowFixture(1, bad)]);
    assert.equal(s.entries[0].prediction.yards.Patriots, null);
    assert.equal(s.entries[0].prediction.tiebreakers['Quarter 1'], undefined);
    assert.equal(scoreOutcome(s, testSeason, s.entries[0], 'Final').rank, null);
});

test('the board opens on the latest confirmed score and falls back to the first quarter', () => {
    const markers = (...periods: string[]) => ({ ...resultFixture(), settled: Object.fromEntries(periods.map(p => [`score:${p}`, true])) });
    assert.equal(latestPeriod(normalizeSnapshot(testSeason, [rowFixture()], markers('Quarter 1', 'Quarter 2')), testSeason), 'Quarter 2');
    assert.equal(latestPeriod(normalizeSnapshot(testSeason, [rowFixture()], markers()), testSeason), 'Quarter 1');
    assert.equal(latestPeriod(normalizeSnapshot(testSeason, [rowFixture()], null), testSeason), 'Quarter 1');
});
