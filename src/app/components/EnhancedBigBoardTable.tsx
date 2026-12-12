'use client';

import { useState } from 'react';
import { periodNames } from '../../data/formdata';
import { scalarOutcome, scoreOutcome, scorePair, type Snapshot } from '../../data/scoring';
import type { Season } from '../../data/seasons';
import { pairText } from './MyPicksCard';

export default function EnhancedBigBoardTable({ season, snapshot }: { season: Season; snapshot: Snapshot }) {
    const [sort, setSort] = useState<'name' | 'final'>('name');
    const entries = [...snapshot.entries].sort((a, b) => {
        if (sort === 'final') {
            const ad = scoreOutcome(snapshot, season, a, 'Final').distance;
            const bd = scoreOutcome(snapshot, season, b, 'Final').distance;
            if (ad !== bd) return ad === null ? 1 : bd === null ? -1 : ad - bd;
        }
        return a.prediction.name.localeCompare(b.prediction.name) || a.id - b.id;
    });
    return <section className="board-panel min-w-0 space-y-4" aria-label="Score predictions">
        <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Scores</h2>
            <label className="text-sm">Sort by <select className="board-select" value={sort} onChange={e => setSort(e.target.value as 'name' | 'final')}><option value="name">Name</option><option value="final">Final distance</option></select></label>
        </div>
        <p className="text-sm text-slate-300">Scores shown as {season.teams.map(t => t.name).join(' / ')}. Final medals include ties at each of the three lowest distinct distances.</p>
        <div className="board-table-scroll" role="region" aria-label="All score picks, scroll horizontally" tabIndex={0}>
            <table className="board-table">
                <thead><tr><th scope="col">Name</th><th scope="col">Anthem</th>{periodNames.map(p => <th scope="col" key={p}>{p}</th>)}{season.teams.map(t => <th scope="col" key={t.name}>{t.name} yards</th>)}</tr></thead>
                <tbody>{entries.map(entry => <tr key={entry.id}>
                    <th scope="row"><span>{entry.prediction.name}</span><small className="block text-slate-300">#{entry.id}</small></th>
                    <td>{entry.prediction.answers[0] ?? 'Missing prediction'}<small className="block">{(() => { const o = scalarOutcome(snapshot, entry, 'anthem'); return o.pending ? 'Pending' : o.winner ? 'Closest' : o.distance === null ? 'Missing prediction' : `${Number(o.distance.toFixed(3))}s away`; })()}</small></td>
                    {periodNames.map(period => {
                        const outcome = scoreOutcome(snapshot, season, entry, period);
                        return <td key={period} className={outcome.winner || outcome.rank ? 'confirmed-result' : ''}>
                            <span className="score-number">{pairText(scorePair(entry.prediction, season, period))}</span>
                            <small className="block">{outcome.pending ? 'Pending' : outcome.distance === null ? 'Missing prediction' : `${outcome.distance} away${outcome.rank ? ` · Rank ${outcome.rank}` : outcome.winner ? ' · Winner' : outcome.closest ? ' · Closest score' : ''}`}</small>
                            {season.tiebreakers[period] && <small className="block text-slate-300">TB: {entry.prediction.tiebreakers[period] ?? 'Missing prediction'}</small>}
                        </td>;
                    })}
                    {season.teams.map(team => {
                        const outcome = scalarOutcome(snapshot, entry, `yards:${team.name}`);
                        return <td key={team.name} className={outcome.winner ? 'confirmed-result' : ''}>{entry.prediction.yards[team.name] ?? 'Missing prediction'}<small className="block">{outcome.pending ? 'Pending' : outcome.winner ? 'Closest' : outcome.distance === null ? 'Missing prediction' : `${outcome.distance} away`}</small></td>;
                    })}
                </tr>)}</tbody>
            </table>
        </div>
    </section>;
}
