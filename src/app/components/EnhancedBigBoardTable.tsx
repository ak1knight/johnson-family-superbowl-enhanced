'use client';

import { useState } from 'react';
import { periodNames, type PeriodName } from '../../data/formdata';
import { isDuplicateName, isSettled, scalarOutcome, scoreOutcome, scorePair, shortId, type BoardEntry, type Snapshot } from '../../data/scoring';
import type { Season } from '../../data/seasons';
import { outcomeText, pairText } from './MyPicksCard';
import { PlayerName } from './pool/CardboardBoard';

const byName = (a: BoardEntry, b: BoardEntry) => a.prediction.name.localeCompare(b.prediction.name) || a.id - b.id;
const byDistance = (a: number | null, b: number | null) => a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b;

function nameList(chosen: BoardEntry[], all: BoardEntry[]) {
    const names = chosen.slice(0, 3).map(entry => isDuplicateName(entry, all) ? `${entry.prediction.name} (#${shortId(entry.id)})` : entry.prediction.name);
    if (chosen.length > 3) names.push(`${chosen.length - 3} more`);
    return new Intl.ListFormat('en').format(names);
}

function scoreLine(snapshot: Snapshot, season: Season, period: PeriodName) {
    const rows = snapshot.entries.map(entry => ({ entry, ...scoreOutcome(snapshot, season, entry, period) }));
    if (rows.every(r => r.pending)) return 'No confirmed score yet, so nobody’s ahead.';
    const closest = rows.filter(r => r.closest);
    if (!closest.length) return 'Nobody has a valid prediction here.';
    const winners = rows.filter(r => r.winner);
    const tie = season.tiebreakers[period];
    const actual = snapshot.results?.tiebreakers[period];
    if (winners.length) {
        return `${nameList(winners.map(r => r.entry), snapshot.entries)} ${winners.length > 1 ? 'tied for the win' : 'won it'}${closest.length > winners.length ? ` on the tiebreaker: ${actual} ${tie}` : ''}.`;
    }
    const who = `${nameList(closest.map(r => r.entry), snapshot.entries)} ${closest[0].distance === 0 ? 'called it exactly' : `${closest.length > 1 ? 'are' : 'is'} closest, ${closest[0].distance} off`}.`;
    return isSettled(snapshot, `tiebreaker:${period}`) && actual != null ? `${who} No valid tiebreaker pick, so there’s no winner.` : `${who} Waiting on the tiebreaker: ${tie}.`;
}

type Props = { season: Season; snapshot: Snapshot; selectedId?: number; isMine: boolean };

export default function EnhancedBigBoardTable({ season, snapshot, selectedId, isMine, period, onPeriod }: Props & { period: PeriodName; onPeriod: (period: PeriodName) => void }) {
    const rows = snapshot.entries.map(entry => ({ entry, outcome: scoreOutcome(snapshot, season, entry, period) }))
        .sort((a, b) => Number(b.outcome.winner) - Number(a.outcome.winner) || byDistance(a.outcome.distance, b.outcome.distance) || byName(a.entry, b.entry));
    const pending = !isSettled(snapshot, `score:${period}`) || scorePair(snapshot.results, season, period) === null;
    const actual = pending ? null : scorePair(snapshot.results, season, period);
    return <section className="board-main min-w-0 space-y-3" aria-label="Score predictions">
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Period">
            {periodNames.map(p => <button key={p} className="board-button whitespace-nowrap !px-0 text-[.8125rem] sm:text-sm" aria-pressed={p === period} onClick={() => onPeriod(p)}>{p}</button>)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="pool-h2 sm:!text-2xl">{actual ? `${season.teams[0].name} ${actual[0]}, ${season.teams[1].name} ${actual[1]}` : `${season.teams[0].name} vs. ${season.teams[1].name}`}</h2>
            {pending ? <span className="pending-tag">Score pending</span> : <span className="confirmed-tag">✓ Score confirmed</span>}
        </div>
        <p>{scoreLine(snapshot, season, period)}</p>
        <table className="board-grid" aria-label={`${period} picks`}>
            <thead><tr><th scope="col">Player</th>{season.teams.map(t => <th scope="col" key={t.name}>{t.name}</th>)}<th scope="col">Result</th></tr></thead>
            <tbody>{rows.map(({ entry, outcome }) => {
                const scores = season.teams.map(t => entry.prediction.scores[t.name]?.[period]);
                const tie = season.tiebreakers[period];
                return <tr key={entry.id} className={entry.id === selectedId ? 'is-selected' : ''}>
                    <th scope="row"><PlayerName name={entry.prediction.name} />{isDuplicateName(entry, snapshot.entries) && <small>#{shortId(entry.id)}</small>}{entry.id === selectedId && <small>{isMine ? 'You' : 'Viewing'}</small>}</th>
                    {scores.map((score, i) => <td key={i}>{score ?? <><span aria-hidden="true">–</span><span className="sr-only">Missing prediction</span></>}</td>)}
                    <td>
                        {outcome.winner ? <span className="marker-ring">Winner</span> : outcome.pending ? 'Pending' : outcome.distance === null ? 'No pick' : outcome.rank ? `Rank ${outcome.rank}` : outcome.distance === 0 ? 'Exact' : `${outcome.distance} off`}
                        {(outcome.winner || outcome.rank) && <small className="mt-1.5">{outcome.distance === 0 ? 'Exact' : `${outcome.distance} off`}</small>}
                        {tie && <small className="mt-1">Tiebreaker {entry.prediction.tiebreakers[period] ?? 'missing'}</small>}
                    </td>
                </tr>;
            })}</tbody>
        </table>
        <p className="pool-muted text-sm">Add up the points missed for each team. Closest wins{season.tiebreakers[period] ? `, with ${season.tiebreakers[period]} as the tiebreaker` : period === 'Final' ? ', and the three lowest distances place' : ''}.</p>
    </section>;
}

export function AllScorePicks({ season, snapshot, selectedId }: Omit<Props, 'isMine'>) {
    const [sort, setSort] = useState<'name' | 'final'>('name');
    const final = (entry: BoardEntry) => scoreOutcome(snapshot, season, entry, 'Final').distance;
    const entries = [...snapshot.entries].sort((a, b) => (sort === 'final' ? byDistance(final(a), final(b)) : 0) || byName(a, b));
    return <details className="board-panel board-full">
        <summary className="min-h-11 cursor-pointer py-2 font-bold">Compare every score, anthem and yardage pick</summary>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="pool-muted text-sm">Scores read {season.teams.map(t => t.name).join(' – ')}.</p>
            <label className="text-sm">Sort by <select className="board-select" value={sort} onChange={e => setSort(e.target.value as 'name' | 'final')}><option value="name">Name</option><option value="final">Final distance</option></select></label>
        </div>
        <div className="board-table-scroll" role="region" aria-label="All score picks, scroll horizontally" tabIndex={0}>
            <table className="board-table">
                <thead><tr><th scope="col">Name</th><th scope="col">Anthem</th>{periodNames.map(p => <th scope="col" key={p}>{p}</th>)}{season.teams.map(t => <th scope="col" key={t.name}>{t.name} yards</th>)}</tr></thead>
                <tbody>{entries.map(entry => <tr key={entry.id} className={entry.id === selectedId ? 'is-selected' : ''}>
                    <th scope="row">{entry.prediction.name}<small className="pool-muted font-normal">#{entry.id}</small></th>
                    <td>{entry.prediction.answers[0] ?? 'Missing prediction'}<small>{(() => { const o = scalarOutcome(snapshot, entry, 'anthem'); return o.pending ? 'Pending' : o.winner ? 'Closest' : o.distance === null ? 'Missing prediction' : `${Number(o.distance.toFixed(3))}s off`; })()}</small></td>
                    {periodNames.map(p => {
                        const outcome = scoreOutcome(snapshot, season, entry, p);
                        return <td key={p} className={outcome.winner || outcome.rank ? 'confirmed-result' : ''}>
                            {pairText(scorePair(entry.prediction, season, p))}
                            <small>{outcomeText(outcome)}</small>
                            {season.tiebreakers[p] && <small className="pool-muted">Tiebreaker {entry.prediction.tiebreakers[p] ?? 'missing'}</small>}
                        </td>;
                    })}
                    {season.teams.map(team => {
                        const outcome = scalarOutcome(snapshot, entry, `yards:${team.name}`);
                        return <td key={team.name} className={outcome.winner ? 'confirmed-result' : ''}>{entry.prediction.yards[team.name] ?? 'Missing prediction'}<small>{outcome.pending ? 'Pending' : outcome.winner ? 'Closest' : outcome.distance === null ? 'Missing prediction' : `${outcome.distance} off`}</small></td>;
                    })}
                </tr>)}</tbody>
            </table>
        </div>
    </details>;
}
