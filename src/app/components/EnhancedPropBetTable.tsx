'use client';

import { isDuplicateName, propOutcome, propTotals, shortId, type Snapshot } from '../../data/scoring';
import type { Season } from '../../data/seasons';
import { PlayerName } from './pool/CardboardBoard';

type Props = { season: Season; snapshot: Snapshot; selectedId?: number };

function standings(season: Season, snapshot: Snapshot) {
    return snapshot.entries.map(entry => ({ entry, ...propTotals(snapshot, season, entry) }))
        .sort((a, b) => b.points - a.points || a.entry.prediction.name.localeCompare(b.entry.prediction.name) || a.entry.id - b.entry.id);
}

export default function EnhancedPropBetTable({ season, snapshot, selectedId, isMine }: Props & { isMine: boolean }) {
    const entries = standings(season, snapshot);
    const total = season.questions.filter((q, i) => i > 0 && q.options).length;
    const confirmed = total - (entries[0]?.pending ?? total);
    return <section className="board-main min-w-0 space-y-3" aria-label="Prop bet standings">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="pool-h2 sm:!text-2xl">Prop Bets</h2>
            <span className={confirmed ? 'confirmed-tag' : 'pending-tag'}>{confirmed} of {total} confirmed</span>
        </div>
        <p>Harder calls are worth more. Tied entries share a rank.</p>
        <table className="board-grid" aria-label="Prop bet standings">
            <thead><tr><th scope="col">Player</th><th scope="col">Rank</th><th scope="col">Correct</th><th scope="col">Points</th></tr></thead>
            <tbody>{entries.map(({ entry, points, hits }) => {
                const rank = entries.filter(e => e.points > points).length + 1;
                const leading = rank === 1 && points > 0;
                return <tr key={entry.id} className={entry.id === selectedId ? 'is-selected' : ''}>
                    <th scope="row"><PlayerName name={entry.prediction.name} />{isDuplicateName(entry, snapshot.entries) && <small>#{shortId(entry.id)}</small>}{entry.id === selectedId && <small>{isMine ? 'You' : 'Viewing'}</small>}</th>
                    <td>{confirmed ? rank : '–'}</td>
                    <td>{hits}</td>
                    <td><span className={leading ? 'marker-ring' : ''}>{points}</span>{leading && <small className="mt-1.5">{confirmed === total ? 'Most points' : 'Leading'}</small>}</td>
                </tr>;
            })}</tbody>
        </table>
        <p className="pool-muted text-sm">The anthem is scored separately, by who’s closest.</p>
    </section>;
}

export function AllPropPicks({ season, snapshot, selectedId }: Props) {
    const questions = season.questions.map((question, index) => ({ question, index })).filter(q => q.index > 0 && q.question.options);
    return <details className="board-panel board-full">
        <summary className="min-h-11 cursor-pointer py-2 font-bold">Compare every prop pick</summary>
        <div className="board-table-scroll mt-2" role="region" aria-label="All prop picks, scroll horizontally" tabIndex={0}>
            <table className="board-table"><thead><tr><th scope="col">Name</th><th scope="col">Points</th>{questions.map(({ question, index }) => <th scope="col" key={index}>{question.short}</th>)}</tr></thead>
                <tbody>{standings(season, snapshot).map(({ entry, points, hits, pending }) => <tr key={entry.id} className={entry.id === selectedId ? 'is-selected' : ''}>
                    <th scope="row">{entry.prediction.name}<small className="pool-muted font-normal">#{entry.id}</small></th>
                    <td>{points}<small>{hits} correct, {pending} pending</small></td>
                    {questions.map(({ index }) => {
                        const outcome = propOutcome(snapshot, season, entry, index);
                        return <td key={index} className={outcome.status === 'Correct' ? 'confirmed-result' : ''}>
                            {outcome.predicted ?? 'Missing prediction'}<small>{outcome.status}, {outcome.points} pts</small><small className="pool-muted">Actual: {outcome.actual ?? 'Pending'}</small>
                        </td>;
                    })}
                </tr>)}</tbody>
            </table>
        </div>
    </details>;
}
