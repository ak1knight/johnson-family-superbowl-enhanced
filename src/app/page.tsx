import Link from 'next/link';
import CardboardBoard, { Dedication, PlayDoodle } from './components/pool/CardboardBoard';
import LocalTime from './components/pool/LocalTime';
import SeasonEntryForm from './components/SeasonEntryForm';
import { entryState, openSeason, seasons } from '../data/seasons';

export const dynamic = 'force-dynamic';

export default function Home() {
    const season = openSeason();
    if (season) return <SeasonEntryForm year={season.year} />;
    const latest = seasons[seasons.length - 1];
    const state = entryState(latest);
    return <main className="pool-ground px-[3%] pt-10">
        <CardboardBoard className="mx-auto max-w-[810px] text-center">
            <PlayDoodle className="mx-auto mb-4 w-40" />
            <h1 className="ink-title">Sunday at the Johnsons</h1>
            <p className="mx-auto mt-6 max-w-md text-lg">
                {state === 'closed' ? 'Picks are locked. See how you’re doing on the board.'
                    : state === 'upcoming' ? <>Picks open <LocalTime iso={latest.entryWindow!.opensAt} />.</>
                    : 'The next pool isn’t open yet. Until the matchup and questions are set, you can look back at past seasons.'}
            </p>
            <Link className="board-button primary mt-6" href={state === 'closed' ? `/big_board?year=${latest.year}` : '/big_board'}>Open Charlie’s Big Board</Link>
            <nav aria-label="Past seasons" className="mt-8 flex flex-wrap justify-center gap-2">
                {[...seasons].reverse().map(s => <Link className="board-button" key={s.year} href={`/big_board?year=${s.year}`}>{s.year}</Link>)}
            </nav>
        </CardboardBoard>
        <Dedication />
    </main>;
}
