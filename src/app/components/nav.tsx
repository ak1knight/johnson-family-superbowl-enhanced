'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import NFLThemeDropdown from './NFLThemeDropdown';

export default function Nav() {
    const path = usePathname();
    return <nav className="pool-nav" aria-label="Main navigation">
        <div className="pool-wrap flex items-center justify-between gap-3 py-2">
            <Link href="/" className="pool-wordmark flex min-h-11 items-center gap-2.5">
                <svg className="hidden sm:block" width="32" height="32" viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor"><path d="M3 35Q0 3 36 4Q40 39 3 35Z" strokeWidth="3" /><path d="M11 27L28 11M12 20L18 26M16 16L22 22M20 12L26 18" strokeWidth="2" /></svg>
                Johnson Family Pool
            </Link>
            <div className="flex items-center gap-2">
                <Link href="/big_board" className="board-button" aria-current={path === '/big_board' ? 'page' : undefined}>Big Board</Link>
                <NFLThemeDropdown />
            </div>
        </div>
    </nav>;
}
