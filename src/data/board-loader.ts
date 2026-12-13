import { normalizeSnapshot } from './scoring';
import type { Season } from './seasons';

export async function loadSnapshot(season: Season, signal: AbortSignal, request: typeof fetch = fetch) {
    const [entries, results] = await Promise.all([
        request(`/api/entry/${season.year}`, { signal, cache: 'no-store' }),
        request(`/api/winningentry/${season.year}`, { signal, cache: 'no-store' }),
    ]);
    if (!entries.ok || !results.ok) throw new Error('The board could not be loaded. Please retry.');
    const [entryData, resultData] = await Promise.all([entries.json(), results.json()]);
    return normalizeSnapshot(season, entryData, resultData);
}
