import Link from 'next/link';
import SeasonEntryForm from './components/SeasonEntryForm';
import { openSeason, seasons } from '../data/seasons';

export const dynamic = 'force-dynamic';

export default function Home() {
    const season = openSeason();
    if (season) return <SeasonEntryForm year={season.year} />;
    return <main className="board-shell min-h-screen px-4 py-12">
        <div className="mx-auto max-w-2xl space-y-6">
            <p className="board-eyebrow">Johnson family watch party</p>
            <h1 className="text-3xl font-bold">The next pool isn’t open yet.</h1>
            <p>We’ll open entries once the matchup, questions, and entry window are confirmed. Until then, visit Charlie’s Big Board.</p>
            <Link className="board-button inline-flex" href="/big_board">Open Charlie’s Big Board</Link>
            <nav aria-label="Past seasons" className="flex flex-wrap gap-3">
                {[...seasons].reverse().map(s => <Link className="board-button" key={s.year} href={`/big_board?year=${s.year}`}>{s.year}</Link>)}
            </nav>
        </div>
    </main>;
}
