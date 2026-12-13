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
