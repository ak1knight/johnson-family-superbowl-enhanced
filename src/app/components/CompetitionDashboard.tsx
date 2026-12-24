'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { entryState, getSeason, parseSeasonYear, seasons, type Season } from '../../data/seasons';
import { loadSnapshot } from '../../data/board-loader';
import type { PeriodName } from '../../data/formdata';
import { latestPeriod, type Snapshot } from '../../data/scoring';
import BigBoardHero from './BigBoardHero';
import EnhancedBigBoardTable, { AllScorePicks } from './EnhancedBigBoardTable';
import EnhancedPropBetTable, { AllPropPicks } from './EnhancedPropBetTable';
import MyPicksCard, { PicksBreakdown } from './MyPicksCard';
import { Dedication } from './pool/Marker';

const pinKey = (year: number) => `johnson:my-picks:${year}`;

export default function CompetitionDashboard() {
    const query = useSearchParams();
    const year = parseSeasonYear(query.get('year')) ?? seasons[seasons.length - 1].year;
    const season = getSeason(year)!;
    return <YearBoard key={year} season={season} entryQuery={query.get('entry')} invalidYear={query.get('year') !== null && parseSeasonYear(query.get('year')) === undefined} />;
}

function subscribeToPins(callback: () => void) {
    window.addEventListener('storage', callback);
    window.addEventListener('johnson-pin', callback);
    return () => { window.removeEventListener('storage', callback); window.removeEventListener('johnson-pin', callback); };
}

function YearBoard({ season, entryQuery, invalidYear }: { season: Season; entryQuery: string | null; invalidYear: boolean }) {
    const year = season.year;
    const router = useRouter();
    const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const [view, setView] = useState<'scores' | 'props'>('scores');
    const [chosenPeriod, setChosenPeriod] = useState<PeriodName | null>(null);
    const pin = useSyncExternalStore(subscribeToPins, () => {
        try { return localStorage.getItem(pinKey(year)) ?? ''; }
        catch { return ''; }
    }, () => '');
    const [pinMessage, setPinMessage] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        loadSnapshot(season, controller.signal).then(data => {
            if (!controller.signal.aborted) setSnapshot(data);
        }).catch(error => {
            if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Unable to load the board.');
        });
        return () => controller.abort();
    }, [season, retry]);

    const current = snapshot?.year === year ? snapshot : null;
    const selectedId = entryQuery ?? pin;
    const selected = current?.entries.find(entry => String(entry.id) === selectedId);
    const selectEntry = (id: string) => {
        // An explicit empty selector suppresses a saved pin across reloads.
        router.replace(`/big_board?year=${year}&entry=${encodeURIComponent(id)}`, { scroll: false });
    };
    const togglePin = () => {
        if (!selected) return;
        try {
            if (pin === String(selected.id)) {
                localStorage.removeItem(pinKey(year));
                setPinMessage('Pin removed from this device.');
            } else {
                localStorage.setItem(pinKey(year), String(selected.id));
                setPinMessage('Pinned on this device for this season.');
            }
            window.dispatchEvent(new Event('johnson-pin'));
        } catch { setPinMessage('This browser can’t save a pin. Bookmark the entry link instead.'); }
    };

    const period = chosenPeriod ?? (current ? latestPeriod(current, season) : 'Quarter 1');
    const isPinned = Boolean(selected && pin === String(selected.id));
    const table = current && { season, snapshot: current, selectedId: selected?.id };

    const state = entryState(season);
    const status = state === 'open' ? 'Entries open' : state === 'upcoming' ? 'Entries open soon' : state === 'closed' ? 'Entries locked' : season.resultsMode === 'legacy' ? 'Past season' : 'Entries not open';

    return <main>
        <div className="pool-wrap pt-1.5">
            <BigBoardHero season={season} availableYears={seasons.map(s => s.year)} onYearChange={next => router.push(`/big_board?year=${next}`, { scroll: false })}>
                {current && current.entries.length > 0 && <div className="flex items-center gap-4" role="group" aria-label="Board view">
                    <button className="board-tab" aria-pressed={view === 'scores'} onClick={() => setView('scores')}>Scores</button>
                    <button className="board-tab" aria-pressed={view === 'props'} onClick={() => setView('props')}>Prop Bets</button>
                </div>}
            </BigBoardHero>
            <div className="space-y-3 empty:hidden [&:not(:empty)]:my-3">
                {invalidYear && <p className="board-notice" role="status">That season isn’t available. Showing {year}.</p>}
                {current && selectedId && !selected && <p className="board-notice" role="status">That entry isn’t on the {year} board. Choose another entry below.</p>}
                {current?.needsReview ? <p className="board-notice" role="status">These results are awaiting host review, so they show as Pending. Everyone’s picks are still here.</p> : current && (current.results === null || current.settled.length === 0) ? <p className="board-notice" role="status">Results pending. Picks are saved; no outcomes have been confirmed yet.</p> : null}
            </div>
            {error ? <div className="board-panel mt-4 space-y-3" role="alert"><p>{error}</p><button className="board-button primary" onClick={() => { setError(''); setSnapshot(null); setRetry(r => r + 1); }}>Retry loading board</button></div> : !current || !table ? <p className="py-6" role="status">Loading {year} picks and results…</p> : <div className="board-layout">
                <div className="min-w-0">
                    {current.entries.length === 0 ? <p className="board-panel mt-4">No entries for {year} yet. Try another season.</p> : view === 'scores'
                        ? <EnhancedBigBoardTable {...table} isMine={isPinned} period={period} onPeriod={setChosenPeriod} />
                        : <EnhancedPropBetTable {...table} isMine={isPinned} />}
                    <p className="mt-2 font-semibold">{status}, {current.entries.length} {current.entries.length === 1 ? 'entry' : 'entries'}.</p>
                </div>
                <MyPicksCard season={season} snapshot={current} period={period} selected={selected} onSelect={selectEntry}
                    pinned={isPinned} onPin={togglePin} pinMessage={pinMessage} />
                {selected && <PicksBreakdown season={season} snapshot={current} selected={selected} />}
                {current.entries.length > 0 && (view === 'scores' ? <AllScorePicks {...table} /> : <AllPropPicks {...table} />)}
            </div>}
        </div>
        <Dedication />
    </main>;
}
