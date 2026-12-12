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

const Yards = observer(React.forwardRef<HTMLDivElement>(function Yards() {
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
    }, [formStore]);
    
    return <>
        <div className="flex gap-4" >
            <div className="w-1/2">
                <h4 className="flex items-center gap-1">{homeTeam.name} {!!homeTeam.icon && <img alt="" style={{width:"1em", height:"1em", verticalAlign: "middle"}} src={homeTeam.icon} />}</h4>
                <input
                    type="number"
                    aria-label={`${homeTeam.name} yards`}
                    value={formStore.team1Yards?.toString() || ''}
                    className="input input-bordered w-full bg-base-200 focus:bg-primary focus:text-primary-content"
                    onChange={(e) => handleYardsChange(TEAM_INDEX.HOME, e.target.value)}
                />
            </div>
            <div className="w-1/2">
                <h4 className="flex items-center gap-1" >{awayTeam.name} {!!awayTeam.icon && <img alt="" style={{width:"1em", height:"1em", verticalAlign: "middle"}} src={awayTeam.icon} />}</h4>
                <input
                    type="number"
                    aria-label={`${awayTeam.name} yards`}
                    value={formStore.team2Yards?.toString() || ''}
                    className="input input-bordered w-full bg-base-200 focus:bg-primary focus:text-primary-content"
                    onChange={(e) => handleYardsChange(TEAM_INDEX.AWAY, e.target.value)}
                />
            </div>
        </div>
    </>
}))

export default Yards