'use client';

import { propOutcome, propTotals, type Snapshot } from '../../data/scoring';
import type { Season } from '../../data/seasons';

export default function EnhancedPropBetTable({ season, snapshot }: { season: Season; snapshot: Snapshot }) {
    const entries = snapshot.entries.map(entry => ({ entry, ...propTotals(snapshot, season, entry) })).sort((a, b) => b.points - a.points || a.entry.prediction.name.localeCompare(b.entry.prediction.name) || a.entry.id - b.entry.id);
    const questions = season.questions.map((question, index) => ({ question, index })).filter(q => q.index > 0 && q.question.options);
    return <section className="board-panel min-w-0 space-y-4" aria-label="Prop bet predictions">
        <h2 className="text-xl font-semibold">Prop Bets</h2>
        <p className="text-sm text-slate-300">Weighted points from confirmed results. Anthem is scored separately.</p>
        <div className="board-table-scroll" role="region" aria-label="All prop picks, scroll horizontally" tabIndex={0}>
            <table className="board-table"><thead><tr><th scope="col">Name</th><th scope="col">Points</th>{questions.map(({ question, index }) => <th scope="col" key={index}>{question.short}</th>)}</tr></thead>
                <tbody>{entries.map(({ entry, points, hits, pending }) => <tr key={entry.id}>
                    <th scope="row">{entry.prediction.name}<small className="block text-slate-300">#{entry.id}</small></th>
                    <td className="score-number">{points}<small className="block">{hits} correct · {pending} pending</small></td>
                    {questions.map(({ index }) => {
                        const outcome = propOutcome(snapshot, season, entry, index);
                        return <td key={index} className={outcome.status === 'Correct' ? 'confirmed-result' : ''}>
                            {outcome.predicted ?? 'Missing prediction'}<small className="block">{outcome.status} · {outcome.points} pts</small><small className="block text-slate-300">Actual: {outcome.actual ?? 'Pending'}</small>
                        </td>;
                    })}
                </tr>)}</tbody>
            </table>
        </div>
    </section>;
}
