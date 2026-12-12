import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleResultsPatch } from '../src/data/results-handler';
import { getSeason } from '../src/data/seasons';
import { entryFixture, testSeason } from './fixtures';

const request = (body: unknown) => new Request('http://localhost/api/winningentry/update/2026', { method: 'PATCH', body: JSON.stringify(body) });
const season = (year: unknown) => year === testSeason.year ? testSeason : undefined;
const noWrite = async () => assert.fail('must not write');

test('patch merges into the stored entry instead of nesting the row wrapper', async () => {
    const stored = entryFixture();
    let saved: unknown;
    const response = await handleResultsPatch(request({ entry: { Patriots: { 'Quarter 1': { score: 7 }, yards: 0 } } }), 2026, {
        season, read: async () => ({ id: '7', entry: stored, updatedAt: 'x', settled: { 'score:Quarter 1': false } }),
        write: async (entry, settled) => { saved = { entry, settled }; },
    });
    assert.equal(response.status, 200);
    const { entry, settled } = saved as { entry: Record<string, unknown>; settled: Record<string, boolean> };
    assert.equal(Object.hasOwn(entry, 'entry'), false);
    assert.equal(Object.hasOwn(entry, 'id'), false);
    assert.deepEqual(entry.Seahawks, stored.Seahawks);
    assert.deepEqual(entry.Patriots, { 'Quarter 1': { score: 7 }, yards: 0 });
    assert.deepEqual(settled, { 'score:Quarter 1': false });
});

test('settlement markers merge, and false corrections are kept', async () => {
    let saved: Record<string, boolean> | undefined;
    await handleResultsPatch(request({ settled: { 'score:Quarter 1': false, anthem: true } }), 2026, {
        season, read: async () => ({ entry: entryFixture(), settled: { 'score:Quarter 1': true, 'prop:1': true } }),
        write: async (_entry, settled) => { saved = settled; },
    });
    assert.deepEqual(saved, { 'score:Quarter 1': false, 'prop:1': true, anthem: true });
});

test('a read failure returns 503 and never writes', async () => {
    const response = await handleResultsPatch(request({ entry: { name: 'x' } }), 2026, {
        season, read: async () => { throw new Error('dynamo down'); }, write: noWrite,
    });
    assert.equal(response.status, 503);
});

test('a missing row starts fresh and a legacy row without markers stays in legacy mode', async () => {
    let saved: unknown = 'unset';
    await handleResultsPatch(request({ entry: { name: 'Winning Entry' } }), 2026, {
        season, read: async () => undefined, write: async (entry, settled) => { saved = { entry, settled }; },
    });
    assert.deepEqual(saved, { entry: { name: 'Winning Entry' }, settled: undefined });
});

test('unknown categories, non-boolean markers, empty bodies, bad JSON and bad years are rejected without writes', async () => {
    for (const body of [{ settled: { 'score:Quarter 9': true } }, { settled: { anthem: 'yes' } }, {}, { entry: [] }]) {
        assert.equal((await handleResultsPatch(request(body), 2026, { season, read: async () => ({}), write: noWrite })).status, 400, JSON.stringify(body));
    }
    const badJson = new Request('http://localhost', { method: 'PATCH', body: '{' });
    assert.equal((await handleResultsPatch(badJson, 2026, { season, read: async () => ({}), write: noWrite })).status, 400);
    assert.equal((await handleResultsPatch(request({ entry: { name: 'x' } }), 1999, { season: getSeason, read: async () => ({}), write: noWrite })).status, 400);
});

test('a write failure is an error', async () => {
    const response = await handleResultsPatch(request({ entry: { name: 'x' } }), 2026, {
        season, read: async () => ({}), write: async () => { throw new Error('boom'); },
    });
    assert.equal(response.status, 503);
});
