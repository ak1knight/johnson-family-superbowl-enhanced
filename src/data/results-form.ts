import { periodNames, type Question, type Team, type TeamName } from './formdata';

export type QuarterScore = { [K in TeamName]?: number } & { tiebreaker?: number };
export type LiveWinningEntry = {
    anthemTime?: string;
    quarter1?: QuarterScore;
    quarter2?: QuarterScore;
    quarter3?: QuarterScore;
    final?: QuarterScore;
    questionAnswers?: { [index: number]: string };
} & { [K in TeamName]?: { yards?: number } };

export const periodKey = (period: string) => period === 'Quarter 1' ? 'quarter1'
    : period === 'Quarter 2' ? 'quarter2'
    : period === 'Quarter 3' ? 'quarter3'
    : 'final';

// Live form state -> the stored results `entry`. Every tiebreaker and answer key is always sent,
// as null when cleared, because the server merges top-level keys and would otherwise keep the old value.
export function toStoredResults(live: LiveWinningEntry, teams: readonly Team[], questions: Question[]): Record<string, unknown> {
    const stored: Record<string, unknown> = {};
    teams.forEach(team => {
        const yards = live[team.name]?.yards;
        const data: Record<string, unknown> = yards === undefined ? {} : { yards };
        periodNames.forEach(period => {
            const score = live[periodKey(period)]?.[team.name];
            if (score !== undefined) data[period] = { score };
        });
        stored[team.name] = data;
    });
    periodNames.forEach(period => {
        const tiebreaker = live[periodKey(period)]?.tiebreaker;
        stored[period] = tiebreaker === undefined ? null : { tiebreaker };
    });
    questions.forEach((question, i) => {
        const response = i === 0 ? live.anthemTime : live.questionAnswers?.[i];
        stored[i] = response ? { question: question.question, response } : null;
    });
    return stored;
}
