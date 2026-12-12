import { periodNames } from './formdata';
import type { Season } from './seasons';

export function record(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function numeric(value: unknown): number | null {
    if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value))) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
}

export function anthemSeconds(value: unknown): number | null {
    if (typeof value === 'string' && /^\d+:[0-5]\d(?:\.\d+)?$/.test(value)) {
        const [minutes, seconds] = value.split(':').map(Number);
        return Number.isFinite(minutes * 60 + seconds) ? minutes * 60 + seconds : null;
    }
    return numeric(value);
}

export function validateEntry(value: unknown, season: Season): { entry: Record<string, unknown>; errors: Record<string, string> } {
    const source = record(value);
    const entry: Record<string, unknown> = {};
    const errors: Record<string, string> = {};
    if (typeof source.name !== 'string' || source.name.trim().length < 2 || source.name.trim().length > 100) {
        errors.name = 'Enter a name between 2 and 100 characters.';
    } else entry.name = source.name.trim();
    const integer = (value: unknown, key: string, label: string) => {
        if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
            errors[key] = `${label}: enter a whole number of zero or more.`;
        }
        return value;
    };
    season.teams.forEach(team => {
        const input = record(source[team.name]);
        const scores: Record<string, unknown> = {};
        periodNames.forEach(period => {
            scores[period] = { score: integer(record(input[period]).score, `${team.name}.${period}`, `${team.name}, ${period}`) };
        });
        scores.yards = integer(input.yards, `${team.name}.yards`, `${team.name} yards`);
        entry[team.name] = scores;
    });
    periodNames.forEach(period => {
        const value = record(source[period]).tiebreaker;
        if (season.tiebreakers[period] || value !== undefined) {
            entry[period] = { tiebreaker: integer(value, period, `${period} tiebreaker`) };
        }
    });
    season.questions.forEach((question, i) => {
        const response = record(source[i]).response;
        if (typeof response !== 'string' || !response.trim() || response.length > 500) {
            errors[`question_${i}`] = `${question.short}: enter an answer.`;
        } else if (i === 0 && anthemSeconds(response) === null) {
            errors[`question_${i}`] = 'Anthem: use M:SS (seconds 00–59) or total seconds.';
        } else if (question.options && !question.options.some(option => option.name === response)) {
            errors[`question_${i}`] = `${question.short}: choose one of the listed options.`;
        }
        entry[i] = { response };
    });
    return { entry, errors };
}
