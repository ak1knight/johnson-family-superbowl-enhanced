import test from 'node:test';
import assert from 'node:assert/strict';
import { FormStore } from '../src/data/form-context';

test('a draft round-trips through JSON, keeping zeros and skipped answers', () => {
    const store = new FormStore('2026');
    assert.equal(store.hasDraft, false);
    store.setTeamScore(0, 2, 0);
    store.setTeamYards(1, 312);
    store.setTiebreaker(1, 40);
    store.setQuestionAnswer(3, 'Safety');
    const copy = new FormStore('2026');
    copy.restoreDraft(JSON.parse(JSON.stringify(store.draft)));
    assert.equal(copy.hasDraft, true);
    assert.deepEqual([...copy.team1Scores], [undefined, undefined, 0, undefined]);
    assert.equal(copy.team2Yards, 312);
    assert.equal(copy.tiebreakers[1], 40);
    assert.deepEqual([...copy.questionAnswers], ['', '', '', 'Safety']);
});

test('junk in storage restores as a blank form', () => {
    for (const junk of [null, 'text', [], { name: 5, team1Scores: 'x', team2Scores: [-1, 1.5, '7', null], answers: [{}, null], team1Yards: 'NaN' }]) {
        const store = new FormStore('2026');
        store.restoreDraft(junk);
        assert.equal(store.hasDraft, false);
    }
});
