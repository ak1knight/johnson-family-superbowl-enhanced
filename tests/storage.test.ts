import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type DynamoDBDocument, PutCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { createUniqueEntry, readAllEntries } from '../src/data/entry-storage';
import { loadSnapshot } from '../src/data/board-loader';
import { entryFixture, testSeason } from './fixtures';

function client(send: (command: PutCommand | ScanCommand) => Promise<unknown>) { return { send } as Pick<DynamoDBDocument, 'send'>; }

test('pagination follows cursors even when a filtered page has no matches', async () => {
    let calls = 0;
    const entries = await readAllEntries(client(async command => {
        assert.ok(command instanceof ScanCommand);
        calls++;
        if (calls === 1) return { Items: [], LastEvaluatedKey: { id: 1 } };
        assert.deepEqual(command.input.ExclusiveStartKey, { id: 1 });
        return { Items: [{ id: 2 }] };
    }), 'TestEntries', 2026);
    assert.equal(calls, 2);
    assert.deepEqual(entries, [{ id: 2 }]);
});

test('conditional create retries collision with a new numeric ID without overwriting', async () => {
    let id = 10;
    const ids: number[] = [];
    const result = await createUniqueEntry(client(async command => {
        assert.ok(command instanceof PutCommand);
        assert.equal(command.input.ConditionExpression, 'attribute_not_exists(id)');
        ids.push(command.input.Item!.id);
        if (ids.length === 1) throw Object.assign(new Error('collision'), { name: 'ConditionalCheckFailedException' });
        return {};
    }), 'TestEntries', entryFixture(), 2026, () => id++);
    assert.equal(result, 11);
    assert.deepEqual(ids, [10, 11]);
});

test('collision retry is bounded and unrelated write failures are never retried', async () => {
    let attempts = 0;
    await assert.rejects(() => createUniqueEntry(client(async () => { attempts++; throw Object.assign(new Error('collision'), { name: 'ConditionalCheckFailedException' }); }), 'TestEntries', {}, 2026, () => 1));
    assert.equal(attempts, 5);
    attempts = 0;
    await assert.rejects(() => createUniqueEntry(client(async () => { attempts++; throw new Error('network'); }), 'TestEntries', {}, 2026, () => 1));
    assert.equal(attempts, 1);
});

test('snapshot loader keeps result read failures as errors and missing results as pending', async () => {
    const signal = new AbortController().signal;
    const fail = (async (url: string | URL | Request) => Response.json(String(url).includes('winningentry') ? { error: 'down' } : [], { status: String(url).includes('winningentry') ? 503 : 200 })) as typeof fetch;
    await assert.rejects(() => loadSnapshot(testSeason, signal, fail));
    const missing = (async (url: string | URL | Request) => Response.json(String(url).includes('winningentry') ? null : [])) as typeof fetch;
    assert.equal((await loadSnapshot(testSeason, signal, missing)).results, null);
});

test('snapshot loader forwards abort signal and disables browser caching for both reads', async () => {
    const signal = new AbortController().signal;
    const options: RequestInit[] = [];
    await loadSnapshot(testSeason, signal, (async (url, init) => { options.push(init!); return Response.json(String(url).includes('winningentry') ? null : []); }) as typeof fetch);
    assert.equal(options.length, 2);
    assert.ok(options.every(o => o.signal === signal && o.cache === 'no-store'));
});
