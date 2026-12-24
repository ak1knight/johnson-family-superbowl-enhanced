import { periodNames, type PeriodName } from './formdata';
import { anthemSeconds, numeric, record } from './entry-validation';
import { categoriesForSeason, type Category, type Season } from './seasons';

export type Prediction = {
    name: string;
    scores: Record<string, Partial<Record<PeriodName, number>>>;
    yards: Record<string, number | null>;
    tiebreakers: Partial<Record<PeriodName, number>>;
    answers: (string | null)[];
    anthem: number | null;
};
export type BoardEntry = { id: number; year: number; prediction: Prediction };
// Entry IDs run to 16 digits; the last four match the end of the ticket number and fit beside a name.
export const shortId = (id: number) => String(id).length > 6 ? `…${String(id).slice(-4)}` : String(id);
export const isDuplicateName = (entry: BoardEntry, entries: BoardEntry[]) => entries.filter(e => e.prediction.name === entry.prediction.name).length > 1;

export type Snapshot = {
    year: number;
    entries: BoardEntry[];
    results: Prediction | null;
    settled: Category[];
    needsReview: boolean;
};

function wholeNumber(value: unknown): number | null {
    const number = numeric(value);
    return number !== null && Number.isSafeInteger(number) ? number : null;
}

export function normalizePrediction(value: unknown, season: Season): Prediction {
    const source = record(value);
    const scores: Prediction['scores'] = {};
    const yards: Prediction['yards'] = {};
    const tiebreakers: Prediction['tiebreakers'] = {};
    season.teams.forEach(team => {
        const data = record(source[team.name]);
        scores[team.name] = {};
        periodNames.forEach(period => {
            const score = wholeNumber(record(data[period]).score);
            if (score !== null) scores[team.name][period] = score;
        });
        yards[team.name] = wholeNumber(data.yards);
    });
    periodNames.forEach(period => {
        const number = wholeNumber(record(source[period]).tiebreaker);
        if (number !== null) tiebreakers[period] = number;
    });
    const answers = season.questions.map((question, i) => {
        const response = record(source[i]).response;
        // Older rows may store an option object. Never trust its embedded point value.
        const answer = typeof response === 'string' ? response : record(response).name;
        if (typeof answer !== 'string' || !answer.trim()) return null;
        if (question.options && !question.options.some(option => option.name === answer)) return null;
        return answer;
    });
    return {
        name: typeof source.name === 'string' && source.name.trim() ? source.name : 'Unnamed entry',
        scores, yards, tiebreakers, answers, anthem: anthemSeconds(answers[0]),
    };
}

export function normalizeSnapshot(season: Season, rows: unknown, winningRow: unknown): Snapshot {
    if (!Array.isArray(rows)) throw new Error('Invalid entries response.');
    if (winningRow !== null && (!Object.keys(record(winningRow)).length || !Object.hasOwn(record(winningRow), 'entry'))) {
        throw new Error('Invalid results response.');
    }
    const entries = rows.flatMap(row => {
        const data = record(row);
        if (Number(data.yearKey) !== season.year || !Number.isSafeInteger(data.id) || Number(data.id) <= 0) return [];
        return [{ id: Number(data.id), year: season.year, prediction: normalizePrediction(data.entry, season) }];
    });
    const resultRow = record(winningRow);
    if (winningRow && ((resultRow.yearKey !== undefined && Number(resultRow.yearKey) !== season.year) ||
        (resultRow.id !== undefined && String(resultRow.id) !== String(season.year - 2019)))) {
        throw new Error('Results belong to a different season.');
    }
    const results = winningRow === null ? null : normalizePrediction(resultRow.entry, season);
    const markers = record(resultRow.settled);
    const hasMarkers = Object.hasOwn(resultRow, 'settled');
    const blankSeed = /^BLANK_WINNING_ENTRY/.test(String(record(resultRow.entry).name ?? ''));
    const settled = results ? categoriesForSeason(season).filter(category => {
        if (hasMarkers || season.resultsMode === 'explicit') return markers[category] === true;
        return !blankSeed && season.reviewedCategories.includes(category);
    }) : [];
    return {
        year: season.year, entries, results, settled,
        needsReview: results !== null && season.resultsMode === 'legacy' && !hasMarkers &&
            (blankSeed || categoriesForSeason(season).some(category => !season.reviewedCategories.includes(category))),
    };
}

export function difference(predicted: number | null | undefined, actual: number | null | undefined): number | null {
    return predicted == null || actual == null || !Number.isFinite(predicted) || !Number.isFinite(actual)
        ? null : Math.abs(predicted - actual);
}

export function scorePair(prediction: Prediction | null, season: Season, period: PeriodName): [number, number] | null {
    const a = prediction?.scores[season.teams[0].name]?.[period];
    const b = prediction?.scores[season.teams[1].name]?.[period];
    return a == null || b == null ? null : [a, b];
}

export function isSettled(snapshot: Snapshot, category: Category): boolean {
    return snapshot.results !== null && snapshot.settled.includes(category);
}

// Null while the host hasn't confirmed a result, or what they confirmed is missing or malformed.
export function confirmedScore(snapshot: Snapshot, season: Season, period: PeriodName): [number, number] | null {
    return isSettled(snapshot, `score:${period}`) ? scorePair(snapshot.results, season, period) : null;
}

export function confirmedTiebreaker(snapshot: Snapshot, period: PeriodName): number | null {
    return isSettled(snapshot, `tiebreaker:${period}`) ? snapshot.results?.tiebreakers[period] ?? null : null;
}

// The period the room cares about right now: the latest one with a confirmed, usable score.
export function latestPeriod(snapshot: Snapshot, season: Season): PeriodName {
    return [...periodNames].reverse().find(p => confirmedScore(snapshot, season, p)) ?? 'Quarter 1';
}

export type DistanceOutcome = { distance: number | null; closest: boolean; winner: boolean; rank: number | null; pending: boolean };
const pendingOutcome: DistanceOutcome = { distance: null, closest: false, winner: false, rank: null, pending: true };

// Every contest here is "closest wins". Ties share the win, and a missing prediction can't win.
const isLowest = (distance: number | null, all: (number | null)[]) => distance !== null && all.every(other => other === null || distance <= other);

export function scoreOutcome(snapshot: Snapshot, season: Season, entry: BoardEntry, period: PeriodName): DistanceOutcome {
    const actual = confirmedScore(snapshot, season, period);
    if (!actual) return pendingOutcome;
    const missedBy = ({ prediction }: BoardEntry) => {
        const pick = scorePair(prediction, season, period);
        return pick && Math.abs(pick[0] - actual[0]) + Math.abs(pick[1] - actual[1]);
    };
    const distance = missedBy(entry);
    const distances = snapshot.entries.map(missedBy);
    const closest = isLowest(distance, distances);

    // Only the closest entries go to the tiebreaker, and nobody wins until it's confirmed.
    const actualTiebreaker = confirmedTiebreaker(snapshot, period);
    const tiebreakerMissedBy = ({ prediction }: BoardEntry) => difference(prediction.tiebreakers[period], actualTiebreaker);
    const wonTiebreaker = () => isLowest(tiebreakerMissedBy(entry), snapshot.entries.filter((_, i) => distances[i] === distance).map(tiebreakerMissedBy));

    // Final only: 1 to 3, counting each distinct distance once.
    const rank = distance === null ? null : 1 + new Set(distances.filter(d => d !== null && d < distance)).size;
    return {
        distance, closest, pending: false,
        winner: closest && (!season.tiebreakers[period] || wonTiebreaker()),
        rank: period === 'Final' && rank !== null && rank <= 3 ? rank : null,
    };
}

export function scalarOutcome(snapshot: Snapshot, entry: BoardEntry, category: 'anthem' | `yards:${string}`): DistanceOutcome {
    const value = (prediction: Prediction | null) => category === 'anthem' ? prediction?.anthem : prediction?.yards[category.slice('yards:'.length)];
    const actual = isSettled(snapshot, category) ? value(snapshot.results) : null;
    if (actual == null) return pendingOutcome;
    const distance = difference(value(entry.prediction), actual);
    const winner = isLowest(distance, snapshot.entries.map(e => difference(value(e.prediction), actual)));
    return { distance, closest: winner, winner, rank: null, pending: false };
}

export type PropOutcome = { status: 'Pending' | 'Correct' | 'Missed' | 'Missing prediction'; predicted: string | null; actual: string | null; points: number };
export function propOutcome(snapshot: Snapshot, season: Season, entry: BoardEntry, index: number): PropOutcome {
    const question = season.questions[index];
    const predicted = entry.prediction.answers[index] ?? null;
    const actual = snapshot.results?.answers[index] ?? null;
    const option = question?.options?.find(o => o.name === actual);
    if (index === 0 || !isSettled(snapshot, `prop:${index}`) || !option) return { status: 'Pending', predicted, actual: null, points: 0 };
    const status = !predicted ? 'Missing prediction' : predicted === actual ? 'Correct' : 'Missed';
    return { status, predicted, actual, points: status === 'Correct' ? option.score : 0 };
}

export function propTotals(snapshot: Snapshot, season: Season, entry: BoardEntry) {
    return season.questions.reduce((total, question, index) => {
        if (index === 0 || !question.options) return total;
        const outcome = propOutcome(snapshot, season, entry, index);
        return { points: total.points + outcome.points, hits: total.hits + Number(outcome.status === 'Correct'), pending: total.pending + Number(outcome.status === 'Pending') };
    }, { points: 0, hits: 0, pending: 0 });
}
