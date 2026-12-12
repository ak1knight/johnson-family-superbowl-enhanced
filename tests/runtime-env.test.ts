import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve('scripts/write-runtime-env.sh');
const token = 'a'.repeat(24);
const stageTables = { SUPERBOWL_ENTRIES_TABLE: 'SuperBowlEntries-stage', WINNING_ENTRY_TABLE: 'WinningEntry-stage' };

function run(vars: Record<string, string>, out = join(mkdtempSync(join(tmpdir(), 'runtime-env-')), '.env.production')) {
    const result = spawnSync('bash', [script, out], { env: { PATH: process.env.PATH, NODE_ENV: 'test', ...vars }, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr, stderr: result.stderr, out, file: existsSync(out) ? readFileSync(out, 'utf8') : null };
}

test('main with token writes token only', () => {
    const r = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: token });
    assert.equal(r.status, 0, r.output);
    assert.equal(r.file, `HOST_ADMIN_TOKEN=${token}\n`);
});

test('stage with stage tables writes all three', () => {
    const r = run({ AWS_BRANCH: 'stage', HOST_ADMIN_TOKEN: token, ...stageTables });
    assert.equal(r.status, 0, r.output);
    assert.equal(r.file, `HOST_ADMIN_TOKEN=${token}\nSUPERBOWL_ENTRIES_TABLE=SuperBowlEntries-stage\nWINNING_ENTRY_TABLE=WinningEntry-stage\n`);
});

test('stage without table vars fails', () => {
    const r = run({ AWS_BRANCH: 'stage', HOST_ADMIN_TOKEN: token });
    assert.equal(r.status, 1);
    assert.equal(r.file, null);
});

test('stage with empty table vars fails', () => {
    assert.equal(run({ AWS_BRANCH: 'stage', SUPERBOWL_ENTRIES_TABLE: '', WINNING_ENTRY_TABLE: '' }).status, 1);
});

test('stage with production table names fails', () => {
    const r = run({ AWS_BRANCH: 'stage', SUPERBOWL_ENTRIES_TABLE: 'SuperBowlEntries', WINNING_ENTRY_TABLE: 'WinningEntry-stage' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /SUPERBOWL_ENTRIES_TABLE/);
    assert.equal(r.file, null);
});

test('stage with one table var fails', () => {
    const r = run({ AWS_BRANCH: 'stage', SUPERBOWL_ENTRIES_TABLE: 'SuperBowlEntries-stage' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /WINNING_ENTRY_TABLE/);
});

test('missing AWS_BRANCH fails', () => {
    assert.equal(run({ HOST_ADMIN_TOKEN: token }).status, 1);
});

test('unsafe token characters fail', () => {
    for (const bad of ['abcdefghijklmnop#x', 'abcdefghijklmnop x', 'abcdefghijklmnop"x', 'abcdefghijklmnop\nx', 'short']) {
        const r = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: bad });
        assert.equal(r.status, 1, JSON.stringify(bad));
        assert.equal(r.file, null);
    }
});

test('values never appear in output', () => {
    const secret = 's3cretTOKENvalue0123';
    const r = run({ AWS_BRANCH: 'stage', HOST_ADMIN_TOKEN: secret, ...stageTables });
    assert.equal(r.status, 0, r.output);
    assert.ok(!r.output.includes(secret));
    assert.ok(!r.output.includes('SuperBowlEntries-stage'));
    const bad = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: 'abcdefghijklmnop#secretTail' });
    assert.ok(!bad.output.includes('secretTail'));
});

test('rerun truncates', () => {
    const first = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: token });
    const second = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: token }, first.out);
    assert.equal(second.file, `HOST_ADMIN_TOKEN=${token}\n`);
});

test('a failed run leaves an earlier good file untouched', () => {
    const good = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: token });
    const bad = run({ AWS_BRANCH: 'stage' }, good.out);
    assert.equal(bad.status, 1);
    assert.equal(readFileSync(good.out, 'utf8'), `HOST_ADMIN_TOKEN=${token}\n`);
});

test('main pointed at the stage tables fails, main with production names passes', () => {
    const bad = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: token, ...stageTables });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /SUPERBOWL_ENTRIES_TABLE/);
    assert.equal(bad.file, null);
    const good = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: token, SUPERBOWL_ENTRIES_TABLE: 'SuperBowlEntries', WINNING_ENTRY_TABLE: 'WinningEntry' });
    assert.equal(good.status, 0, good.output);
});

test('main without a token fails, so game night never ships with saving disabled', () => {
    for (const vars of [{ AWS_BRANCH: 'main' }, { AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: '' }] as Record<string, string>[]) {
        const r = run(vars);
        assert.equal(r.status, 1);
        assert.match(r.stderr, /HOST_ADMIN_TOKEN/);
    }
});

test('table names must be plain DynamoDB names: quoted, padded or ARN forms of production fail', () => {
    for (const name of ['"SuperBowlEntries"', ' SuperBowlEntries', "'SuperBowlEntries'", 'arn:aws:dynamodb:us-west-1:1:table/SuperBowlEntries', 'Super Bowl']) {
        const r = run({ AWS_BRANCH: 'stage', HOST_ADMIN_TOKEN: token, SUPERBOWL_ENTRIES_TABLE: name, WINNING_ENTRY_TABLE: 'WinningEntry-stage' });
        assert.equal(r.status, 1, name);
        assert.equal(r.file, null);
    }
    const main = run({ AWS_BRANCH: 'main', HOST_ADMIN_TOKEN: token, SUPERBOWL_ENTRIES_TABLE: 'SuperBowlEntries', WINNING_ENTRY_TABLE: '"WinningEntry"' });
    assert.equal(main.status, 1);
});
