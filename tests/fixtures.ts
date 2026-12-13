import { periodNames } from '../src/data/formdata';
import { categoriesForSeason, getSeason, type Season } from '../src/data/seasons';

export const testSeason: Season = {
    ...getSeason(2026)!, resultsMode: 'explicit',
    entryWindow: { opensAt: '2026-01-01T00:00:00-07:00', locksAt: '2026-02-08T16:30:00-07:00' },
};
export const openTime = Date.parse('2026-02-01T12:00:00-07:00');
export function entryFixture(season = testSeason, name = 'Sample Alex', score = 0): Record<string, unknown> {
    return {
        name,
        ...Object.fromEntries(season.teams.map(team => [team.name, {
            ...Object.fromEntries(periodNames.map(period => [period, { score }])), yards: 0,
        }])),
        ...Object.fromEntries(periodNames.map(period => [period, { tiebreaker: 0 }])),
        ...Object.fromEntries(season.questions.map((question, i) => [i, { response: question.options?.[0].name ?? '1:30' }])),
    };
}
export const rowFixture = (id = 1, entry = entryFixture(), year = 2026) => ({ id, yearKey: year, entry });
export const resultFixture = (season = testSeason, entry = entryFixture(season)) => ({
    id: String(season.year - 2019), entry,
    settled: Object.fromEntries(categoriesForSeason(season).map(category => [category, true])),
});
