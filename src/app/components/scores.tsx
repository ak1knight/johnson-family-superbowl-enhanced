import React, { useContext, useMemo, useCallback } from "react"
import { periodNames, getTiebreakerForQuarter, PeriodName } from "../../data/formdata"
import { FormContext, QUARTERS, TEAM_INDEX } from "@/data/form-context"
import { observer } from "mobx-react"
import { usePerformanceMonitor, memoizeWithLRU } from "../../utils/performance"


// Memoized helper function to parse score input with validation
const parseScore = memoizeWithLRU((value: string): number | undefined => {
    // Handle empty string explicitly
    if (value === '') {
        return undefined;
    }
    const parsed = parseInt(value, 10);
    // Explicitly check for 0 to ensure it's preserved
    if (parsed === 0) {
        return 0;
    }
    return isNaN(parsed) ? undefined : Math.max(0, Math.min(999, parsed));
}, 100);

// After a failed submit, showMissing marks the boxes that are still blank.
const Scores = observer(function Scores({ showMissing, onEdit }: { showMissing: boolean; onEdit: () => void }) {
    const formStore = useContext(FormContext);
    
    // Performance monitoring
    usePerformanceMonitor('Scores', process.env.NODE_ENV === 'development');

    // Memoize team data to avoid recalculation
    const { homeTeam, awayTeam } = useMemo(() => ({
        homeTeam: formStore.homeTeam,
        awayTeam: formStore.awayTeam
    }), [formStore.homeTeam, formStore.awayTeam]);

    // Immediate update handlers for instant UI feedback
    const handleScoreChange = useCallback((teamIndex: 0 | 1, quarterIndex: number, value: string) => {
        const score = parseScore(value);
        // Update immediately for instant visual feedback
        formStore.setTeamScore(teamIndex, quarterIndex, score);
        onEdit();
    }, [formStore, onEdit]);

    const handleTiebreakerChange = useCallback((quarterIndex: number, value: string) => {
        const tiebreakerValue = parseScore(value);
        // Update immediately for instant visual feedback
        formStore.setTiebreaker(quarterIndex, tiebreakerValue);
        onEdit();
    }, [formStore, onEdit]);

    // Memoized tiebreaker text to avoid repeated API calls
    const tiebreakerTexts = useMemo(() => {
        return periodNames.reduce((acc, q, index) => {
            if (index !== QUARTERS.FINAL) {
                try {
                    acc[index] = getTiebreakerForQuarter(formStore.year, q as PeriodName);
                } catch (error) {
                    console.warn(`Failed to get tiebreaker for ${q}:`, error);
                    acc[index] = '';
                }
            }
            return acc;
        }, {} as Record<number, string>);
    }, [formStore.year]);
    
    const numberInput = { type: 'number', min: 0, inputMode: 'numeric', className: 'pool-input mt-1' } as const;

    return <div className="space-y-6">
        {periodNames.map((q, j) => <fieldset key={q}>
            <legend className="font-bold">{q}</legend>
            <div className="mt-2 grid grid-cols-2 gap-4">
                {([[homeTeam, TEAM_INDEX.HOME, formStore.team1Scores], [awayTeam, TEAM_INDEX.AWAY, formStore.team2Scores]] as const).map(([team, index, scores]) => <label key={team.name} className="min-w-0">
                    <span className="flex items-center gap-2">{!!team.icon && <img alt="" className="h-5 w-5 object-contain" src={team.icon} />}{team.name}</span>
                    <input {...numberInput} aria-label={`${team.name} ${q} score`} aria-invalid={showMissing && scores[j] == null} value={scores[j] ?? ''} onChange={e => handleScoreChange(index, j, e.target.value)} />
                </label>)}
            </div>
            {j !== QUARTERS.FINAL && <label className="mt-3 block">
                <span className="text-sm">Tiebreaker: {tiebreakerTexts[j] || 'not set for this season'}</span>
                <input {...numberInput} aria-label={`${q} tiebreaker`} aria-invalid={showMissing && formStore.tiebreakers[j] == null} value={formStore.tiebreakers[j] ?? ''} onChange={e => handleTiebreakerChange(j, e.target.value)} />
            </label>}
        </fieldset>)}
    </div>
})

export default Scores
