import { Suspense } from 'react';
import CompetitionDashboard from '../components/CompetitionDashboard';

export default function BigBoard() {
    return <Suspense fallback={<main className="pool-wrap py-6" role="status">Loading Charlie’s Big Board…</main>}><CompetitionDashboard /></Suspense>;
}
