import Link from 'next/link';
import { Dedication, Lettering } from './components/pool/Marker';

export default function NotFound() {
    return <main>
        <div className="pool-form pt-6">
            <Lettering className="smaller">Out of bounds.</Lettering>
            <p className="mt-3 text-lg">There’s no page here.</p>
            <Link className="board-button primary mt-5" href="/big_board">Open Charlie’s Big Board</Link>
        </div>
        <Dedication />
    </main>;
}
