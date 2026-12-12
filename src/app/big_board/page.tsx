import { Suspense } from 'react';
import CompetitionDashboard from '../components/CompetitionDashboard';

export default function BigBoard() {
    return <Suspense fallback={<main className="board-shell min-h-screen p-6" role="status">Loading Charlie’s Big Board…</main>}><CompetitionDashboard /></Suspense>;
}
