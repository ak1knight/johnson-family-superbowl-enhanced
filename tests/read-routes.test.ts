import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from '../src/data/index';
import { GET as getResults } from '../src/app/api/winningentry/[year]/route';
import { GET as getEntries } from '../src/app/api/entry/[year]/route';

const req = new Request('http://localhost');
const params = (year: string) => ({ params: Promise.resolve({ year }) });

test('result GET returns explicit null for missing rows and 503 for failed reads', async t => {
    const read = t.mock.method(data, 'getWinningEntry', async () => undefined);
    const missing = await getResults(req, params('2026'));
    assert.equal(missing.status, 200);
    assert.equal(await missing.json(), null);
    assert.equal(missing.headers.get('cache-control'), 'no-store');
    read.mock.mockImplementation(async () => { throw new Error('database unavailable'); });
    assert.equal((await getResults(req, params('2026'))).status, 503);
});

test('archive GET routes reject partial or unsupported year strings before storage', async t => {
    const read = t.mock.method(data, 'readEntries', async () => []);
    for (const year of ['2026junk', '2027', 'NaN', '0', '2026.0']) {
        assert.equal((await getEntries(req, params(year))).status, 400);
        assert.equal((await getResults(req, params(year))).status, 400);
    }
    assert.equal(read.mock.callCount(), 0);
    assert.equal((await getEntries(req, params('2020'))).status, 200);
});
