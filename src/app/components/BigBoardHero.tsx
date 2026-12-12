'use client';

import { entryState, type Season } from '../../data/seasons';

export default function BigBoardHero({ season, availableYears, onYearChange, totalEntries }: {
    season: Season; availableYears: number[]; onYearChange: (year: number) => void; totalEntries?: number;
}) {
    const state = entryState(season);
    return <header className="space-y-4 border-b border-white/20 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="board-eyebrow">Johnson family watch party</p>
            <label className="flex items-center gap-2 text-sm">Season
                <select className="board-select" value={season.year} onChange={e => onYearChange(Number(e.target.value))}>
                    {[...availableYears].reverse().map(year => <option key={year} value={year}>{year}</option>)}
                </select>
            </label>
        </div>
        <h1 className="text-2xl font-bold sm:text-4xl">Charlie’s Big Board</h1>
        <div className="flex flex-wrap items-center gap-2 text-lg">
            {season.teams.map((team, i) => <span key={team.name} className="flex items-center gap-2">
                {i === 1 && <span className="text-sm text-slate-300">vs</span>}
                <span className={`rounded border-l-4 px-3 py-1 ${i === 0 ? 'border-primary' : 'border-secondary'}`}>{team.name}</span>
            </span>)}
        </div>
        <p className="text-sm text-slate-300">{state === 'open' ? 'Entries open' : state === 'upcoming' ? 'Entries open soon' : state === 'closed' ? 'Entries locked' : season.resultsMode === 'legacy' ? 'Archive · Entries closed' : 'Entries not open'}
            {totalEntries !== undefined && ` · ${totalEntries} ${totalEntries === 1 ? 'entry' : 'entries'}`}
        </p>
    </header>;
}
