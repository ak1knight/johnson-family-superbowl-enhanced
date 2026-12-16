'use client';

import { periodNames, type PeriodName } from '../../data/formdata';
import { difference, isSettled, propOutcome, propTotals, scalarOutcome, scoreOutcome, scorePair, shortId, type BoardEntry, type DistanceOutcome, type Snapshot } from '../../data/scoring';
import type { Season } from '../../data/seasons';
import { PlayerName } from './pool/CardboardBoard';

export function pairText(pair: [number, number] | null) { return pair ? `${pair[0]} – ${pair[1]}` : 'Missing prediction'; }

export function outcomeText(outcome: DistanceOutcome) {
    if (outcome.pending) return 'Pending';
    if (outcome.distance === null) return 'Missing prediction';
    const distance = outcome.distance === 0 ? 'Exact score' : `${outcome.distance} off`;
    const place = outcome.rank ? `Rank ${outcome.rank}` : outcome.winner ? 'Winner' : outcome.closest && outcome.distance > 0 ? 'Closest score' : '';
    return place ? `${distance}, ${place}` : distance;
}

// "3 off for the Oaks, 0 for the Pines": how a combined distance was reached.
function distanceParts(snapshot: Snapshot, season: Season, entry: BoardEntry, period: PeriodName) {
    const pick = scorePair(entry.prediction, season, period);
    const actual = scorePair(snapshot.results, season, period);
    return pick && actual ? `${Math.abs(pick[0] - actual[0])} off for the ${season.teams[0].name}, ${Math.abs(pick[1] - actual[1])} for the ${season.teams[1].name}.` : null;
}

export default function MyPicksCard({ season, snapshot, period, selected, onSelect, pinned, onPin, pinMessage }: {
    season: Season; snapshot: Snapshot; period: PeriodName; selected: BoardEntry | undefined; onSelect: (id: string) => void;
    pinned: boolean; onPin: () => void; pinMessage: string;
}) {
    const totals = selected ? propTotals(snapshot, season, selected) : null;
    const outcome = selected ? scoreOutcome(snapshot, season, selected, period) : null;
    const parts = selected && outcome && !outcome.pending && outcome.distance ? distanceParts(snapshot, season, selected, period) : null;
    return <section className="board-panel board-side space-y-3" aria-labelledby="my-picks-title">
        <h2 id="my-picks-title" className="pool-h2">My Picks</h2>
        <div>
            <label className="pool-muted block text-sm" htmlFor="my-entry">Choose your entry</label>
            <select id="my-entry" className="board-select mt-1 w-full" value={selected?.id ?? ''} onChange={e => onSelect(e.target.value)}>
                <option value="">Select an entry for {season.year}</option>
                {snapshot.entries.map(entry => <option key={entry.id} value={entry.id}>{entry.prediction.name} · #{shortId(entry.id)}</option>)}
            </select>
        </div>
        {!selected || !outcome ? <p className="pool-muted text-sm">Find your name to see how you’re doing. If two people share a name, check the entry number.</p> : <>
            <dl className="pool-rows">
                <div><dt>{period} pick</dt><dd>{pairText(scorePair(selected.prediction, season, period))}</dd></div>
                <div><dt>Result</dt><dd>{outcomeText(outcome)}</dd></div>
                <div><dt>Prop points</dt><dd>{totals!.points}{totals!.pending > 0 && <span className="pool-muted block text-sm font-normal">{totals!.pending} pending</span>}</dd></div>
            </dl>
            {parts && <p className="text-sm">{parts}</p>}
            <a className="board-button primary w-full" href="#breakdown">See every pick</a>
            <div className="flex flex-wrap gap-2 text-sm">
                <button className="board-button flex-1" onClick={onPin}>{pinned ? 'Unpin from this device' : 'Pin on this device'}</button>
                <button className="board-button flex-1" onClick={() => onSelect('')}>Clear selection</button>
            </div>
        </>}
        {pinMessage && <p role="status" className="text-sm">{pinMessage}</p>}
    </section>;
}

export function PicksBreakdown({ season, snapshot, selected }: { season: Season; snapshot: Snapshot; selected: BoardEntry }) {
    const totals = propTotals(snapshot, season, selected);
    const anthem = scalarOutcome(snapshot, selected, 'anthem');
    return <section id="breakdown" className="board-panel board-full scroll-mt-4 space-y-5" aria-labelledby="breakdown-title">
        <div>
            <h2 id="breakdown-title"><PlayerName name={selected.prediction.name} /></h2>
            <p className="pool-muted text-sm">Every pick on entry #{selected.id}. Scores read {season.teams.map(t => t.name).join(' – ')}.</p>
        </div>
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {periodNames.map(period => {
                const outcome = scoreOutcome(snapshot, season, selected, period);
                const tie = season.tiebreakers[period];
                const actualTie = isSettled(snapshot, `tiebreaker:${period}`) ? snapshot.results?.tiebreakers[period] : undefined;
                const tieDistance = difference(selected.prediction.tiebreakers[period], actualTie);
                const parts = !outcome.pending && outcome.distance ? distanceParts(snapshot, season, selected, period) : null;
                return <div key={period}>
                    <h3 className="font-bold">{period}</h3>
                    <dl className="pool-rows">
                        <div><dt>Picked</dt><dd>{pairText(scorePair(selected.prediction, season, period))}</dd></div>
                        <div><dt>Actual</dt><dd>{outcome.pending ? 'Pending' : pairText(scorePair(snapshot.results, season, period))}</dd></div>
                        <div><dt>Result</dt><dd className={outcome.winner || outcome.rank ? 'confirmed-result' : ''}>{outcomeText(outcome)}</dd></div>
                        {tie && <div><dt>{tie}</dt><dd>{selected.prediction.tiebreakers[period] ?? 'Missing prediction'}<span className="pool-muted block text-sm font-normal">{actualTie == null ? 'Actual pending' : `${actualTie} actual${tieDistance !== null ? `, ${tieDistance} off` : ''}`}</span></dd></div>}
                    </dl>
                    {parts && <p className="pool-muted text-sm">{parts}</p>}
                </div>;
            })}
            <div>
                <h3 className="font-bold">Anthem and yards</h3>
                <dl className="pool-rows">
                    <div><dt>National anthem</dt><dd>{selected.prediction.anthem == null ? 'Missing prediction' : `${selected.prediction.anthem}s`}<span className={`block text-sm ${anthem.winner ? 'confirmed-result' : 'pool-muted font-normal'}`}>{anthem.pending ? 'Actual pending' : `${snapshot.results?.anthem}s actual${anthem.distance === null ? '' : `, ${Number(anthem.distance.toFixed(3))}s off`}${anthem.winner ? ', Closest' : ''}`}</span></dd></div>
                    {season.teams.map(team => {
                        const outcome = scalarOutcome(snapshot, selected, `yards:${team.name}`);
                        return <div key={team.name}><dt>{team.name} yards</dt><dd>{selected.prediction.yards[team.name] ?? 'Missing prediction'}<span className={`block text-sm ${outcome.winner ? 'confirmed-result' : 'pool-muted font-normal'}`}>{outcome.pending ? 'Actual pending' : `${snapshot.results?.yards[team.name]} actual${outcome.distance === null ? '' : `, ${outcome.distance} off`}${outcome.winner ? ', Closest' : ''}`}</span></dd></div>;
                    })}
                </dl>
            </div>
        </div>
        <div>
            <h3 className="font-bold">Props: {totals.points} points, {totals.hits} correct, {totals.pending} pending</h3>
            <ul className="grid gap-x-8 sm:grid-cols-2">
                {season.questions.map((q, i) => {
                    if (i === 0 || !q.options) return null;
                    const outcome = propOutcome(snapshot, season, selected, i);
                    return <li key={i} className="flex items-baseline justify-between gap-4 border-b border-[--pool-line] py-2">
                        <span className="min-w-0"><span className="block">{q.short}</span><span className="pool-muted block text-sm">Picked {outcome.predicted ?? 'nothing'}{outcome.actual && `. Actual: ${outcome.actual}`}</span></span>
                        <span className={`text-right font-bold ${outcome.status === 'Correct' ? 'confirmed-result whitespace-nowrap' : ''}`}>{outcome.status === 'Correct' ? `+${outcome.points} pts` : outcome.status}</span>
                    </li>;
                })}
            </ul>
        </div>
    </section>;
}
