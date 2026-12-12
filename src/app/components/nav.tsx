import Link from 'next/link';
import NFLThemeDropdown from './NFLThemeDropdown';

export default function Nav() {
    return <nav className="board-nav flex flex-wrap items-center justify-between gap-2 px-4 py-3" aria-label="Main navigation">
        <Link href="/" className="flex min-h-11 items-center text-sm font-semibold sm:text-lg">Johnson Family Pool</Link>
        <div className="flex flex-wrap items-center gap-2">
            <Link href="/big_board" className="board-button">Big Board</Link>
            <NFLThemeDropdown />
        </div>
    </nav>;
}
