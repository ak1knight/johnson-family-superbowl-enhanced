'use client';

import type { ReactNode } from 'react';
import type { Season } from '../../data/seasons';
import { Lettering } from './pool/Marker';

// On a phone the season sits beside the tabs; with room, it's lettered big beside the title.
export default function BigBoardHero({ season, availableYears, onYearChange, children }: {
    season: Season; availableYears: number[]; onYearChange: (year: number) => void; children?: ReactNode;
}) {
    return <header className="board-head">
        <Lettering>Charlie’s Big Board</Lettering>
        <div className="flex items-center gap-4 min-[900px]:order-last min-[900px]:col-span-2">{children}</div>
        <label><span className="sr-only">Season</span>
            <select className="season-select" value={season.year} onChange={e => onYearChange(Number(e.target.value))}>
                {[...availableYears].reverse().map(year => <option key={year} value={year}>{year}</option>)}
            </select>
        </label>
    </header>;
}
