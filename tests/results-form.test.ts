import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toStoredResults } from '../src/data/results-form';
import { normalizePrediction } from '../src/data/scoring';
import { testSeason } from './fixtures';

const [home, away] = testSeason.teams.map(t => t.name);

test('cleared tiebreakers, anthem and answers are sent as null so the server forgets them', () => {
    const stored = toStoredResults({}, testSeason.teams, testSeason.questions);
    for (const period of ['Quarter 1', 'Quarter 2', 'Quarter 3', 'Final']) assert.equal(stored[period], null, period);
    testSeason.questions.forEach((_q, i) => assert.equal(stored[i], null, `question ${i}`));
    assert.deepEqual(stored[home], {});
    assert.equal(Object.hasOwn(stored, 'name'), false); // never overwrite a BLANK_WINNING_ENTRY seed name
});

test('set values survive, including zero, and the anthem field wins over a stale answer 0', () => {
    const stored = toStoredResults({
        anthemTime: '1:58', quarter1: { [home]: 0, [away]: 7, tiebreaker: 0 }, [home]: { yards: 0 },
        questionAnswers: { 0: 'stale', 1: testSeason.questions[1].options![0].name },
    } as never, testSeason.teams, testSeason.questions);
    const p = normalizePrediction(stored, testSeason);
    assert.deepEqual([p.scores[home]['Quarter 1'], p.scores[away]['Quarter 1'], p.tiebreakers['Quarter 1'], p.yards[home]], [0, 7, 0, 0]);
    assert.equal(p.anthem, 118);
    assert.equal(p.answers[1], testSeason.questions[1].options![0].name);
    assert.equal(stored['Quarter 2'], null);
});
