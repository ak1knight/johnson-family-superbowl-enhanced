'use client';

import { entryState, type Season } from '../../data/seasons';
import { PlayDoodle } from './pool/CardboardBoard';

export default function BigBoardHero({ season, availableYears, onYearChange, totalEntries }: {
    season: Season; availableYears: number[]; onYearChange: (year: number) => void; totalEntries?: number;
}) {
    const state = entryState(season);
    return <header className="mb-5 grid items-center gap-x-4 gap-y-2 min-[900px]:grid-cols-[170px_1fr_170px]">
        <PlayDoodle className="hidden w-[150px] min-[900px]:block" />
        <h1 className="ink-title">Charlie’s Big Board</h1>
        <div className="flex items-center justify-between gap-3 min-[900px]:flex-col min-[900px]:items-end min-[900px]:gap-1">
            <label className="flex items-center gap-2 text-sm">Season
                <select className="board-select" value={season.year} onChange={e => onYearChange(Number(e.target.value))}>
                    {[...availableYears].reverse().map(year => <option key={year} value={year}>{year}</option>)}
                </select>
            </label>
            <p className="pool-muted whitespace-nowrap text-right text-sm">{state === 'open' ? 'Entries open' : state === 'upcoming' ? 'Entries open soon' : state === 'closed' ? 'Entries locked' : season.resultsMode === 'legacy' ? 'Past season' : 'Entries not open'}
                {totalEntries !== undefined && `, ${totalEntries} ${totalEntries === 1 ? 'entry' : 'entries'}`}
            </p>
        </div>
    </header>;
}
