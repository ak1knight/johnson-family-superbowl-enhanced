'use client';

import { useState } from 'react';
import { periodNames, type PeriodName } from '../../data/formdata';
import { confirmedScore, confirmedTiebreaker, isDuplicateName, scalarOutcome, scoreOutcome, scorePair, shortId, type BoardEntry, type DistanceOutcome, type Snapshot } from '../../data/scoring';
import type { Season } from '../../data/seasons';
import { outcomeText, pairText } from './MyPicksCard';
import { PlayerCell } from './PlayerCell';
import { Ring } from './pool/Marker';

const byName = (a: BoardEntry, b: BoardEntry) => a.prediction.name.localeCompare(b.prediction.name) || a.id - b.id;
const byDistance = (a: number | null, b: number | null) => a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b;

function nameList(chosen: BoardEntry[], all: BoardEntry[]) {
    const names = chosen.slice(0, 3).map(entry => isDuplicateName(entry, all) ? `${entry.prediction.name} (#${shortId(entry.id)})` : entry.prediction.name);
    if (chosen.length > 3) names.push(`${chosen.length - 3} more`);
    return new Intl.ListFormat('en').format(names);
}

type Row = { entry: BoardEntry; outcome: DistanceOutcome };

function scoreLine(rows: Row[], snapshot: Snapshot, season: Season, period: PeriodName) {
    if (rows.every(r => r.outcome.pending)) return 'No confirmed score yet, so nobody’s ahead.';
    const closest = rows.filter(r => r.outcome.closest);
    if (!closest.length) return 'Nobody has a valid prediction here.';
    const winners = rows.filter(r => r.outcome.winner);
    const tie = season.tiebreakers[period];
    const actual = confirmedTiebreaker(snapshot, period);
    if (winners.length) {
        return `${nameList(winners.map(r => r.entry), snapshot.entries)} ${winners.length > 1 ? 'tied for the win' : 'won it'}${closest.length > winners.length ? ` on the tiebreaker: ${actual} ${tie}` : ''}.`;
    }
    const who = `${nameList(closest.map(r => r.entry), snapshot.entries)} ${closest[0].outcome.distance === 0 ? 'called it exactly' : `${closest.length > 1 ? 'are' : 'is'} closest, ${closest[0].outcome.distance} off`}.`;
    return actual !== null ? `${who} No valid tiebreaker pick, so there’s no winner.` : `${who} Waiting on the tiebreaker: ${tie}.`;
}

type Props = { season: Season; snapshot: Snapshot; selectedId?: number; isMine: boolean };

const ordinal = (rank: number) => ['1st', '2nd', '3rd'][rank - 1];
const off = (distance: number) => distance === 0 ? 'Exact' : `${distance} off`;
const missing = <><span aria-hidden="true">–</span><span className="sr-only">Missing prediction</span></>;

export default function EnhancedBigBoardTable({ season, snapshot, selectedId, isMine, period, onPeriod }: Props & { period: PeriodName; onPeriod: (period: PeriodName) => void }) {
    const outcomes = snapshot.entries.map(entry => ({ entry, outcome: scoreOutcome(snapshot, season, entry, period) }));
    const rows = [...outcomes].sort((a, b) => Number(b.outcome.winner) - Number(a.outcome.winner) || byDistance(a.outcome.distance, b.outcome.distance) || byName(a.entry, b.entry));
    const actual = confirmedScore(snapshot, season, period);
    const tie = season.tiebreakers[period];
    const player = (entry: BoardEntry, ring = false) => <PlayerCell entry={entry} all={snapshot.entries} note={entry.id !== selectedId ? undefined : isMine ? 'You' : 'Viewing'} ring={ring} />;
    // The score line is also the period switch.
    const periodButton = (p: PeriodName) => {
        const score = confirmedScore(snapshot, season, p);
        return <button key={p} className="period" aria-pressed={p === period} onClick={() => onPeriod(p)}>{p}<b>{score ? score.join('–') : <><span aria-hidden="true">–</span><span className="sr-only">, not confirmed</span></>}</b></button>;
    };
    return <section aria-label="Score predictions">
        <div className="period-line min-[900px]:hidden" role="group" aria-label="Period">{periodNames.map(periodButton)}</div>
        <p className="py-2 min-[900px]:pb-3 min-[900px]:text-xl">
            {actual && <span className="hidden min-[900px]:inline">{period}: {season.teams[0].name} {actual[0]}, {season.teams[1].name} {actual[1]}. </span>}
            {scoreLine(outcomes, snapshot, season, period)}
        </p>

        <table className="board-grid min-[900px]:hidden" aria-label={`${period} picks`}>
            <thead><tr><th scope="col">Player</th>{season.teams.map(t => <th scope="col" key={t.name}>{t.name}</th>)}<th scope="col" className="whitespace-nowrap">Off by</th>{tie ? <th scope="col">Tie</th> : <th scope="col">Place</th>}</tr></thead>
            <tbody>{rows.map(({ entry, outcome }) => <tr key={entry.id} className={entry.id === selectedId ? 'is-selected' : ''}>
                {player(entry, outcome.winner)}
                {season.teams.map(t => <td key={t.name}>{entry.prediction.scores[t.name]?.[period] ?? missing}</td>)}
                <td className="plain">{outcome.pending ? <><span aria-hidden="true">–</span><span className="sr-only">Pending</span></> : outcome.distance === null ? 'No pick' : outcome.distance === 0 ? 'Exact' : outcome.distance}</td>
                <td className="plain">{tie ? entry.prediction.tiebreakers[period] ?? missing : outcome.rank ? ordinal(outcome.rank) : '–'}</td>
            </tr>)}</tbody>
        </table>

        <table className="board-grid wide hidden min-[900px]:[display:table]" aria-label="Picks for every period">
            <thead><tr><th scope="col">Player</th>{periodNames.map(p => <th scope="col" key={p}>{periodButton(p)}</th>)}</tr></thead>
            <tbody>{rows.map(({ entry }) => <tr key={entry.id} className={entry.id === selectedId ? 'is-selected' : ''}>
                {player(entry)}
                {periodNames.map(p => {
                    const outcome = scoreOutcome(snapshot, season, entry, p);
                    const pick = scorePair(entry.prediction, season, p)?.join('–') ?? missing;
                    const notes = outcome.pending || outcome.distance === null ? [] : [outcome.winner ? 'Winner' : off(outcome.distance)];
                    if (outcome.rank && !outcome.winner) notes.push(ordinal(outcome.rank));
                    if (p === period && season.tiebreakers[p]) notes.push(`tie ${entry.prediction.tiebreakers[p] ?? 'missing'}`);
                    return <td key={p} className={p === period ? 'current' : ''}>{outcome.winner ? <Ring>{pick}</Ring> : pick}{notes.length > 0 && <small>{notes.join(', ')}</small>}</td>;
                })}
            </tr>)}</tbody>
        </table>
        <p className="mt-3">Add up the points missed for each team. Closest wins{tie ? `, with ${tie} as the tiebreaker` : period === 'Final' ? ', and the three lowest distances place' : ''}.</p>
    </section>;
}

const scalarText = (outcome: DistanceOutcome, unit = '') => outcome.pending ? 'Pending' : outcome.winner ? 'Closest' : outcome.distance === null ? 'Missing prediction' : `${Number(outcome.distance.toFixed(3))}${unit} off`;

export function AllScorePicks({ season, snapshot, selectedId }: Omit<Props, 'isMine'>) {
    const [sort, setSort] = useState<'name' | 'final'>('name');
    const final = (entry: BoardEntry) => scoreOutcome(snapshot, season, entry, 'Final').distance;
    const entries = [...snapshot.entries].sort((a, b) => (sort === 'final' ? byDistance(final(a), final(b)) : 0) || byName(a, b));
    return <details className="board-panel board-full">
        <summary className="min-h-11 cursor-pointer py-2 font-bold">Compare every score, anthem and yardage pick</summary>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="pool-muted">Scores read {season.teams.map(t => t.name).join(' – ')}.</p>
            <label>Sort by <select className="board-select" value={sort} onChange={e => setSort(e.target.value as 'name' | 'final')}><option value="name">Name</option><option value="final">Final distance</option></select></label>
        </div>
        <div className="board-table-scroll" role="region" aria-label="All score picks, scroll horizontally" tabIndex={0}>
            <table className="board-table">
                <thead><tr><th scope="col">Name</th><th scope="col">Anthem</th>{periodNames.map(p => <th scope="col" key={p}>{p}</th>)}{season.teams.map(t => <th scope="col" key={t.name}>{t.name} yards</th>)}</tr></thead>
                <tbody>{entries.map(entry => <tr key={entry.id} className={entry.id === selectedId ? 'is-selected' : ''}>
                    <th scope="row">{entry.prediction.name}<small className="pool-muted font-normal">#{entry.id}</small></th>
                    <td>{entry.prediction.answers[0] ?? 'Missing prediction'}<small>{scalarText(scalarOutcome(snapshot, entry, 'anthem'), 's')}</small></td>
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
                        return <td key={team.name} className={outcome.winner ? 'confirmed-result' : ''}>{entry.prediction.yards[team.name] ?? 'Missing prediction'}<small>{scalarText(outcome)}</small></td>;
                    })}
                </tr>)}</tbody>
            </table>
        </div>
    </details>;
}
