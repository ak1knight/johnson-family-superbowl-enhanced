import React, { useContext, useMemo, useCallback } from "react"
import { FormContext, TEAM_INDEX } from "@/data/form-context";
import { observer } from "mobx-react";
import { usePerformanceMonitor, memoizeWithLRU } from "../../utils/performance";


// Memoized helper function to parse yards input with validation
const parseYards = memoizeWithLRU((value: string): number | undefined => {
    if (value === '') return undefined;
    const parsed = parseInt(value);
    return isNaN(parsed) ? undefined : Math.max(0, Math.min(9999, parsed));
}, 100);

// After a failed submit, showMissing marks the boxes that are still blank.
const Yards = observer(function Yards({ showMissing, onEdit }: { showMissing: boolean; onEdit: () => void }) {
    const formStore = useContext(FormContext);
    
    // Performance monitoring
    usePerformanceMonitor('Yards', process.env.NODE_ENV === 'development');

    // Memoize team data to avoid recalculation
    const { homeTeam, awayTeam } = useMemo(() => ({
        homeTeam: formStore.homeTeam,
        awayTeam: formStore.awayTeam
    }), [formStore.homeTeam, formStore.awayTeam]);

    // Immediate yards change handler for instant visual feedback
    const handleYardsChange = useCallback((teamIndex: 0 | 1, value: string) => {
        const yards = parseYards(value);
        // Update immediately for instant visual feedback
        formStore.setTeamYards(teamIndex, yards);
        onEdit();
    }, [formStore, onEdit]);
    
    return <div className="grid grid-cols-2 gap-4">
        {([[homeTeam, TEAM_INDEX.HOME, formStore.team1Yards], [awayTeam, TEAM_INDEX.AWAY, formStore.team2Yards]] as const).map(([team, index, yards]) => <label key={team.name} className="min-w-0">
            <span className="flex items-center gap-2">{!!team.icon && <img alt="" className="h-5 w-5 object-contain" src={team.icon} />}{team.name}</span>
            <input type="number" min={0} inputMode="numeric" className="pool-input mt-1" aria-label={`${team.name} yards`} aria-invalid={showMissing && yards == null} value={yards ?? ''} onChange={e => handleYardsChange(index, e.target.value)} />
        </label>)}
    </div>
})

export default Yards
