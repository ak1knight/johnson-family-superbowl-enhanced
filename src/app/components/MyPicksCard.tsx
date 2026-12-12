'use client';

import { periodNames } from '../../data/formdata';
import { difference, isSettled, propOutcome, propTotals, scalarOutcome, scoreOutcome, scorePair, type BoardEntry, type Snapshot } from '../../data/scoring';
import type { Season } from '../../data/seasons';

export function pairText(pair: [number, number] | null) { return pair ? `${pair[0]} – ${pair[1]}` : 'Missing prediction'; }

export default function MyPicksCard({ season, snapshot, selected, onSelect, pinned, onPin, pinMessage }: {
    season: Season; snapshot: Snapshot; selected: BoardEntry | undefined; onSelect: (id: string) => void;
    pinned: boolean; onPin: () => void; pinMessage: string;
}) {
    const totals = selected ? propTotals(snapshot, season, selected) : null;
    const anthem = selected ? scalarOutcome(snapshot, selected, 'anthem') : null;
    return <section className="board-panel space-y-4" aria-labelledby="my-picks-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="my-picks-title" className="text-xl font-semibold">My Picks</h2>
            {selected && <button className="board-button" onClick={() => onSelect('')}>Clear selection</button>}
        </div>
        <label className="block text-sm" htmlFor="my-entry">Choose your entry</label>
        <select id="my-entry" className="board-select w-full" value={selected?.id ?? ''} onChange={e => onSelect(e.target.value)}>
            <option value="">Select an entry for {season.year}</option>
            {snapshot.entries.map(entry => <option key={entry.id} value={entry.id}>{entry.prediction.name} · #{entry.id}</option>)}
        </select>
        {!selected ? <p className="text-sm text-slate-300">Find your predictions here, or browse everyone’s picks below. Entries with the same name have separate IDs.</p> : <>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0"><p className="break-words font-semibold">{selected.prediction.name}</p><p className="break-all text-xs text-slate-300">Entry #{selected.id}</p></div>
                <button className="board-button" onClick={onPin}>{pinned ? 'Unpin from this device' : 'Pin on this device'}</button>
            </div>
            {pinMessage && <p role="status" className="text-sm">{pinMessage}</p>}
            <h3 className="font-semibold">Scores <span className="text-sm font-normal text-slate-300">({season.teams.map(t => t.name).join(' / ')})</span></h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {periodNames.map(period => {
                    const outcome = scoreOutcome(snapshot, season, selected, period);
                    const tie = season.tiebreakers[period];
                    const actualTie = isSettled(snapshot, `tiebreaker:${period}`) ? snapshot.results?.tiebreakers[period] : undefined;
                    const tieDistance = difference(selected.prediction.tiebreakers[period], actualTie);
                    return <div className="rounded-lg border border-white/15 p-3" key={period}>
                        <h4 className="mb-2 text-sm font-semibold">{period}</h4>
                        <dl className="grid grid-cols-2 gap-2 text-sm">
                            <dt className="text-slate-300">Your pick</dt><dd className="score-number text-right">{pairText(scorePair(selected.prediction, season, period))}</dd>
                            <dt className="text-slate-300">Actual</dt><dd className="score-number text-right">{outcome.pending ? 'Pending' : pairText(scorePair(snapshot.results, season, period))}</dd>
                        </dl>
                        <p className={`mt-2 text-sm ${outcome.winner || outcome.rank ? 'confirmed-result' : ''}`}>{outcome.pending ? 'Pending' : outcome.distance === null ? 'Missing prediction' : `${outcome.distance === 0 ? 'Correct · Exact score' : `Missed · ${outcome.distance} points away`}${outcome.rank ? ` · Rank ${outcome.rank}` : outcome.winner ? ' · Winner' : outcome.closest ? ' · Closest score' : ''}`}</p>
                        {tie && <p className="mt-2 text-xs text-slate-300">{tie}: {selected.prediction.tiebreakers[period] ?? 'Missing prediction'} / {actualTie ?? 'Pending'} actual{tieDistance !== null && ` · ${tieDistance} away`}</p>}
                    </div>;
                })}
            </div>
            <div className="space-y-2 border-t border-white/15 pt-3 text-sm">
                <h3 className="font-semibold">Anthem &amp; yardage</h3>
                <p>Anthem: <span className="score-number">{selected.prediction.anthem == null ? 'Missing prediction' : `${selected.prediction.anthem}s`}</span> predicted · {anthem?.pending ? 'Pending' : `${snapshot.results?.anthem}s actual · ${anthem?.distance == null ? 'Missing prediction' : `${Number(anthem.distance.toFixed(3))} seconds away`}`}{anthem?.winner && <span className="confirmed-result"> · Closest</span>}</p>
                {season.teams.map(team => {
                    const outcome = scalarOutcome(snapshot, selected, `yards:${team.name}`);
                    return <p key={team.name}>{team.name} yards: {selected.prediction.yards[team.name] ?? 'Missing prediction'} predicted · {outcome.pending ? 'Pending' : `${snapshot.results?.yards[team.name]} actual · ${outcome.distance ?? 'Missing prediction'} away`}{outcome.winner && <span className="confirmed-result"> · Closest</span>}</p>;
                })}
            </div>
            <details className="border-t border-white/15 pt-3">
                <summary className="min-h-11 cursor-pointer py-2 font-semibold">Prop Bets · {totals?.hits} correct · {totals?.points} points · {totals?.pending} pending</summary>
                <ul className="divide-y divide-white/15">
                    {season.questions.map((q, i) => {
                        if (i === 0 || !q.options) return null;
                        const outcome = propOutcome(snapshot, season, selected, i);
                        return <li key={i} className="space-y-1 py-3 text-sm">
                            <p className="font-semibold">{q.short}</p>
                            <p className="break-words">Your pick: {outcome.predicted ?? 'Missing prediction'}</p>
                            <p className="text-slate-300">Actual: {outcome.actual ?? 'Pending'}</p>
                            <p className={outcome.status === 'Correct' ? 'confirmed-result' : ''}>{outcome.status} · {outcome.points} points</p>
                        </li>;
                    })}
                </ul>
            </details>
        </>}
    </section>;
}
