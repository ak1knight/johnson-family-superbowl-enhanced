import { Suspense } from 'react';
import CompetitionDashboard from '../components/CompetitionDashboard';

export default function BigBoard() {
    return <Suspense fallback={<main className="pool-ground p-6 text-white" role="status">Loading Charlie’s Big Board…</main>}><CompetitionDashboard /></Suspense>;
}
