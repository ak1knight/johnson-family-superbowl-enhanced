// A disposable copy lets browser tests open a synthetic season without a production bypass.
import { cp, mkdtemp, readFile, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { CreateTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocument, PutCommand } from '@aws-sdk/lib-dynamodb';
import { entryFixture, resultFixture, rowFixture, testSeason } from '../fixtures';
import { getSeason } from '../../src/data/seasons';

async function main() {
    const endpoint = process.env.TEST_DYNAMO_ENDPOINT;
    if (!endpoint || new URL(endpoint).hostname !== '127.0.0.1') throw new Error('Browser tests require disposable TEST_DYNAMO_ENDPOINT on 127.0.0.1.');
    const root = resolve('.');
    const directory = await mkdtemp(join(tmpdir(), 'johnson-e2e-'));
    for (const file of ['src', 'public', 'package.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs', 'tailwind.config.ts']) await cp(join(root, file), join(directory, file), { recursive: true });
    await symlink(join(root, 'node_modules'), join(directory, 'node_modules'), 'dir');
    const seasonsPath = join(directory, 'src/data/seasons.ts');
    let seasons = await readFile(seasonsPath, 'utf8');
    const window = { opensAt: new Date(Date.now() - 86_400_000).toISOString(), locksAt: new Date(Date.now() + 86_400_000).toISOString() };
    seasons = seasons.replace('entryWindow: null,', `entryWindow: year === 2026 ? ${JSON.stringify(window)} : null,`);
    seasons = seasons.replace("resultsMode: year <= 2026 ? 'legacy' : 'explicit'", "resultsMode: year === 2026 ? 'explicit' : 'legacy'");
    await writeFile(seasonsPath, seasons);
    const client = new DynamoDBClient({ region: 'us-west-1', endpoint, credentials: { accessKeyId: 'localtest', secretAccessKey: 'localtest' } });
    const document = DynamoDBDocument.from(client);
    for (const [name, keyType] of [['SuperBowlEntries', 'N'], ['WinningEntry', 'S']] as const) {
        try {
            await client.send(new CreateTableCommand({ TableName: name, KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }], AttributeDefinitions: [{ AttributeName: 'id', AttributeType: keyType }], BillingMode: 'PAY_PER_REQUEST' }));
        } catch (error) { if (!(error instanceof Error) || error.name !== 'ResourceInUseException') throw error; }
    }
    for (const item of [rowFixture(101), rowFixture(102, entryFixture(testSeason, 'Sample Alex')), rowFixture(103, { name: 'Sample Sparse', 5: { response: 'bad value' } }), rowFixture(201, entryFixture(getSeason(2025)!, 'Sample Archive'), 2025)]) {
        await document.send(new PutCommand({ TableName: 'SuperBowlEntries', Item: item }));
    }
    await document.send(new PutCommand({ TableName: 'WinningEntry', Item: resultFixture() }));
    await document.send(new PutCommand({ TableName: 'WinningEntry', Item: { id: '6', entry: entryFixture(getSeason(2025)!, 'Sample Result') } }));
    client.destroy();
    const child = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', '3099'], {
        cwd: directory, stdio: 'inherit', env: { ...process.env, LOCAL_DYNAMO_DB_ENDPOINT: endpoint, AWS_ACCESS_KEY_ID: 'localtest', AWS_SECRET_ACCESS_KEY: 'localtest', AWS_SESSION_TOKEN: '', NEXT_TELEMETRY_DISABLED: '1', HOST_ADMIN_TOKEN: 'browser-fixture-host-token' },
    });
    let stopping = false;
    async function stop() {
        if (stopping) return;
        stopping = true;
        child.kill('SIGTERM');
        await rm(directory, { recursive: true, force: true });
    }
    process.on('SIGTERM', () => void stop());
    process.on('SIGINT', () => void stop());
    child.on('exit', code => { void stop().then(() => process.exit(code ?? 0)); });
}
main().catch(error => { console.error(error); process.exit(1); });
