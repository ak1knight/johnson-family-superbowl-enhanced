import Link from 'next/link';
import LocalTime from './components/pool/LocalTime';
import { Dedication, Lettering } from './components/pool/Marker';
import SeasonEntryForm from './components/SeasonEntryForm';
import { entryState, openSeason, seasons } from '../data/seasons';

export const dynamic = 'force-dynamic';

export default function Home() {
    const season = openSeason();
    if (season) return <SeasonEntryForm year={season.year} />;
    const latest = seasons[seasons.length - 1];
    const state = entryState(latest);
    return <main>
        <div className="pool-form pt-6 sm:pt-12">
            <Lettering>Sunday at the Johnsons</Lettering>
            <p className="mt-5 text-lg">
                {state === 'closed' ? 'Picks are locked. See how you’re doing on the board.'
                    : state === 'upcoming' ? <>Picks open <LocalTime iso={latest.entryWindow!.opensAt} />.</>
                    : 'The next pool isn’t open yet. Until the matchup and questions are set, you can look back at past seasons.'}
            </p>
            <Link className="board-button primary mt-6 w-full text-lg" href={state === 'closed' ? `/big_board?year=${latest.year}` : '/big_board'}>Open Charlie’s Big Board</Link>
            <nav aria-label="Past seasons" className="mt-8 grid grid-cols-4 gap-2">
                {[...seasons].reverse().map(s => <Link className="nav-link written justify-center text-2xl" key={s.year} href={`/big_board?year=${s.year}`}>{s.year}</Link>)}
            </nav>
        </div>
        <Dedication />
    </main>;
}
