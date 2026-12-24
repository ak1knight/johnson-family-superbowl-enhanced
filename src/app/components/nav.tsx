'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import NFLThemeDropdown from './NFLThemeDropdown';

export default function Nav() {
    const path = usePathname();
    return <nav aria-label="Main navigation">
        <div className="cut-edge" />
        <div className="pool-wrap flex items-center justify-between gap-3 py-1">
            <Link href="/" className="pool-wordmark flex min-h-11 items-center">Johnson Family Pool</Link>
            <div className="flex items-center gap-3">
                <Link href="/big_board" className="nav-link" aria-current={path === '/big_board' ? 'page' : undefined}>Big Board</Link>
                <NFLThemeDropdown />
            </div>
        </div>
        <div className="team-stripe" />
    </nav>;
}
