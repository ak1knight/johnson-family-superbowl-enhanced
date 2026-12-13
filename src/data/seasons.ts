import { periodNames, questions, teams, tiebreakers, type PeriodName, type Question, type Team } from './formdata';

export type Category = `score:${PeriodName}` | `tiebreaker:${PeriodName}` | `yards:${string}` | 'anthem' | `prop:${number}`;
export type Season = {
    year: number;
    teams: readonly [Team, Team];
    questions: Question[];
    questionSetVersion: string;
    tiebreakers: Partial<Record<PeriodName, string>>;
    // Null means no approved entry window. Never infer dates from the runtime year.
    entryWindow: { opensAt: string; locksAt: string } | null;
    resultsMode: 'explicit' | 'legacy';
    reviewedCategories: readonly Category[];
};

export function categoriesForSeason(season: Season): Category[] {
    return [
        ...periodNames.map(p => `score:${p}` as const),
        ...periodNames.filter(p => season.tiebreakers[p]).map(p => `tiebreaker:${p}` as const),
        ...season.teams.map(t => `yards:${t.name}` as const),
        'anthem',
        ...season.questions.flatMap((q, i) => i > 0 && q.options ? [`prop:${i}` as const] : []),
    ];
}

// Host-approved overrides live here; leaving a year absent keeps submissions closed.
const seasonApprovals: Partial<Record<number, Pick<Season, 'entryWindow' | 'reviewedCategories'>>> = {};

// Archives remain readable. Host review is required before legacy values count as results.
// Add future seasons only with approved questions and ISO dates with explicit offsets.
export const seasons: readonly Season[] = Object.keys(teams).map(Number).sort((a, b) => a - b).map(year => ({
    year, teams: teams[year], questions: questions[year], questionSetVersion: `${year}-v1`,
    tiebreakers: tiebreakers[year] ?? {}, entryWindow: null,
    resultsMode: year <= 2026 ? 'legacy' : 'explicit', reviewedCategories: [],
    ...seasonApprovals[year],
}));

export function getSeason(year: unknown): Season | undefined {
    return typeof year === 'number' && Number.isInteger(year) ? seasons.find(s => s.year === year) : undefined;
}

export function parseSeasonYear(value: string | null): number | undefined {
    return value && /^\d{4}$/.test(value) && getSeason(Number(value)) ? Number(value) : undefined;
}

export function entryState(season: Season, now = Date.now()): 'unconfigured' | 'upcoming' | 'open' | 'closed' {
    const window = season.entryWindow;
    const hasOffset = (value: string) => /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value);
    if (!window || !hasOffset(window.opensAt) || !hasOffset(window.locksAt)) return 'unconfigured';
    const opens = Date.parse(window.opensAt);
    const locks = Date.parse(window.locksAt);
    if (!Number.isFinite(opens) || !Number.isFinite(locks) || opens >= locks) return 'unconfigured';
    return now < opens ? 'upcoming' : now < locks ? 'open' : 'closed';
}

export function openSeason(now = Date.now()): Season | undefined {
    return [...seasons].reverse().find(s => entryState(s, now) === 'open');
}
