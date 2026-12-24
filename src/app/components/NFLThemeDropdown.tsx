'use client';

import { useTheme } from '../../contexts/ThemeContext';
import { defaultTheme, findTheme, teamThemes } from '../../data/themes';

// The native select sits invisibly over the button, so phones and keyboards get their own picker.
export default function NFLThemeDropdown() {
    const { theme, setTheme } = useTheme();
    return <label className="board-button relative !border-0 !bg-transparent !pr-0">
        <span className="h-4 w-4 flex-none rounded-full border-2 border-current" style={{ background: 'oklch(var(--p))' }} />
        <span className="hidden sm:inline" aria-hidden="true">{(findTheme(theme) ?? defaultTheme).name}</span>
        <svg className="h-3 w-3 flex-none fill-current" viewBox="0 0 2048 2048" aria-hidden="true"><path d="M1799 349l242 241-1017 1017L7 590l242-241 775 775 775-775z" /></svg>
        <select className="absolute inset-0 h-full w-full cursor-pointer bg-white text-base text-[--ink] opacity-0" aria-label="Team colors" value={theme} onChange={e => setTheme(e.target.value)}>
            <option value={defaultTheme.value}>{defaultTheme.name}</option>
            {teamThemes.map(({ division, teams }) => <optgroup key={division} label={division}>
                {teams.map(team => <option key={team.value} value={team.value}>{team.name}</option>)}
            </optgroup>)}
        </select>
    </label>;
}
