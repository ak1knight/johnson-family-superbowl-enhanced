import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CreateTableCommand, DeleteTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocument, GetCommand } from '@aws-sdk/lib-dynamodb';
import { createUniqueEntry, readAllEntries } from '../../src/data/entry-storage';
import { handleEntryRequest } from '../../src/data/entry-handler';
import { entryFixture, openTime, testSeason } from '../fixtures';

const endpoint = process.env.TEST_DYNAMO_ENDPOINT;
if (!endpoint || new URL(endpoint).hostname !== '127.0.0.1') throw new Error('Set TEST_DYNAMO_ENDPOINT to disposable DynamoDB on 127.0.0.1.');
const client = new DynamoDBClient({ region: 'us-west-1', endpoint, credentials: { accessKeyId: 'localtest', secretAccessKey: 'localtest' } });
const document = DynamoDBDocument.from(client);

test('local DynamoDB: synthetic submit, receipt lookup, collision and simultaneous inserts preserve every row', async () => {
    const table = `JohnsonRelease1Test_${Date.now()}`;
    await client.send(new CreateTableCommand({ TableName: table, KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }], AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'N' }], BillingMode: 'PAY_PER_REQUEST' }));
    try {
        let nextId = 100;
        const save = (entry: Record<string, unknown>, year: number) => createUniqueEntry(document, table, entry, year, () => nextId++);
        const request = new Request('http://localhost/api/entry/new', { method: 'POST', body: JSON.stringify({ year: 2026, entry: entryFixture() }) });
        const response = await handleEntryRequest(request, { save, season: () => testSeason, now: () => openTime });
        assert.equal(response.status, 201);
        const receipt = await response.json();
        const saved = await document.send(new GetCommand({ TableName: table, Key: { id: receipt.entryId }, ConsistentRead: true }));
        assert.equal(saved.Item?.yearKey, receipt.year);
        assert.deepEqual(saved.Item?.entry, entryFixture());
        nextId = 100; // Deliberately collide with the saved entry.
        const concurrent = await Promise.all([save(entryFixture(testSeason, 'Sample Blair'), 2026), save(entryFixture(testSeason, 'Sample Casey'), 2026)]);
        assert.equal(new Set(concurrent).size, 2);
        assert.ok(concurrent.every(id => id !== receipt.entryId));
        assert.equal((await readAllEntries(document, table, 2026)).length, 3);
        const unchanged = await document.send(new GetCommand({ TableName: table, Key: { id: receipt.entryId } }));
        assert.deepEqual(unchanged.Item?.entry, entryFixture());
    } finally {
        await client.send(new DeleteTableCommand({ TableName: table }));
        client.destroy();
    }
});
