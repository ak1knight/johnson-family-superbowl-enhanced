import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleEntryRequest } from '../src/data/entry-handler';
import { validateEntry } from '../src/data/entry-validation';
import { entryState, getSeason, parseSeasonYear } from '../src/data/seasons';
import { entryFixture, openTime, testSeason } from './fixtures';

const request = (body: unknown) => new Request('http://localhost/api/entry/new', { method: 'POST', body: JSON.stringify(body) });
const dependencies = { season: (year: unknown) => year === testSeason.year ? testSeason : undefined, now: () => openTime, save: async () => 123 };

test('valid entry returns receipt with explicitly selected year and preserves all zeroes', async () => {
    let saved: unknown;
    const response = await handleEntryRequest(request({ year: 2026, entry: entryFixture() }), { ...dependencies, save: async (entry, year) => { saved = { entry, year }; return 123; } });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { success: true, entryId: 123, year: 2026 });
    assert.deepEqual(saved, { entry: entryFixture(), year: 2026 });
});

test('missing, unsupported and malformed years or entries return 400 without writes', async () => {
    for (const body of [{}, null, [], { year: '2026', entry: entryFixture() }, { year: 2027, entry: entryFixture() }, { year: 2026 }, { year: 2026, entry: [] }]) {
        const response = await handleEntryRequest(request(body), { ...dependencies, save: async () => assert.fail('must not write') });
        assert.equal(response.status, 400);
    }
    const badJson = new Request('http://localhost', { method: 'POST', body: '{' });
    assert.equal((await handleEntryRequest(badJson, dependencies)).status, 400);
});

test('closed, upcoming, and unconfigured seasons reject valid entries with 409', async () => {
    for (const now of [Date.parse(testSeason.entryWindow!.opensAt) - 1, Date.parse(testSeason.entryWindow!.locksAt), Date.parse(testSeason.entryWindow!.locksAt) + 1]) {
        assert.equal((await handleEntryRequest(request({ year: 2026, entry: entryFixture() }), { ...dependencies, now: () => now, save: async () => assert.fail('must not write') })).status, 409);
    }
    assert.equal((await handleEntryRequest(request({ year: 2026, entry: entryFixture() }), { ...dependencies, season: getSeason })).status, 409);
});

test('entry window boundaries use server time and require timezone-qualified configuration', () => {
    assert.equal(entryState(testSeason, Date.parse(testSeason.entryWindow!.opensAt)), 'open');
    assert.equal(entryState(testSeason, Date.parse(testSeason.entryWindow!.locksAt)), 'closed');
    assert.equal(entryState({ ...testSeason, entryWindow: { opensAt: '2026-01-01T00:00:00', locksAt: testSeason.entryWindow!.locksAt } }, openTime), 'unconfigured');
    assert.equal(parseSeasonYear('2026junk'), undefined);
    assert.equal(parseSeasonYear('2026'), 2026);
});

test('server validation requires scores, yards, applicable tiebreakers and exact seasonal options', () => {
    const entry = entryFixture();
    entry.Patriots = { Final: { score: false }, yards: -1 };
    entry['Quarter 1'] = { tiebreaker: null };
    entry[0] = { response: '1:60' };
    entry[1] = { response: 'heads' };
    const { errors } = validateEntry(entry, testSeason);
    for (const key of ['Patriots.Final', 'Patriots.yards', 'Quarter 1', 'question_0', 'question_1']) assert.ok(errors[key], key);
    const valid = entryFixture(); delete valid.Final;
    assert.deepEqual(validateEntry(valid, testSeason).errors, {});
});

test('failed save is an error, never a successful receipt', async () => {
    const response = await handleEntryRequest(request({ year: 2026, entry: entryFixture() }), { ...dependencies, save: async () => { throw new Error('database down'); } });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).entryId, undefined);
});

test('client form store applies the server anthem rule, so the form never accepts what the API rejects', async () => {
    const { FormStore } = await import('../src/data/form-context');
    const store = new FormStore('2026');
    store.name = 'Sample Alex';
    store.team1Scores = [0, 0, 0, 0]; store.team2Scores = [0, 0, 0, 0];
    store.team1Yards = 0; store.team2Yards = 0; store.tiebreakers = [0, 0, 0, 0];
    store.questionAnswers = testSeason.questions.map(q => q.options?.[0].name ?? '1:30');
    for (const [anthem, ok] of [['1:30', true], ['90', true], ['1:60', false], ['abc', false]] as const) {
        store.questionAnswers[0] = anthem;
        const entry = { ...store.entry, [0]: { response: anthem } };
        assert.equal(store.isValid(testSeason.questions), ok, anthem);
        assert.equal(!validateEntry(entry, testSeason).errors.question_0, ok, `server ${anthem}`);
    }
});
