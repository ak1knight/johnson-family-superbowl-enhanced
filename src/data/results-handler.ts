import { categoriesForSeason, getSeason, type Season } from './seasons';
import { record } from './entry-validation';

type Dependencies = {
    read: (year: number) => Promise<unknown>;
    write: (entry: Record<string, unknown>, settled: Record<string, boolean> | undefined, year: number) => Promise<void>;
    season?: (year: unknown) => Season | undefined;
};

// Merges a partial results update into the stored row's `entry` and `settled` maps.
// A failed read never writes: guessing at the current row is how results get wiped.
export async function handleResultsPatch(req: Request, year: number, dependencies: Dependencies): Promise<Response> {
    const season = (dependencies.season ?? getSeason)(year);
    if (!season) return Response.json({ error: 'Select a supported season year.' }, { status: 400 });
    let body: Record<string, unknown>;
    try { body = record(await req.json()); }
    catch { return Response.json({ error: 'Request must contain valid JSON.' }, { status: 400 }); }

    const entry = record(body.entry);
    const settled = record(body.settled);
    const known = new Set<string>(categoriesForSeason(season));
    const badMarkers = Object.entries(settled).filter(([key, value]) => !known.has(key) || typeof value !== 'boolean');
    if (badMarkers.length) {
        return Response.json({ error: `Unknown or non-boolean settlement markers: ${badMarkers.map(([key]) => key).join(', ')}` }, { status: 400 });
    }
    if (!Object.keys(entry).length && !Object.keys(settled).length) {
        return Response.json({ error: 'Send results in `entry` or markers in `settled`.' }, { status: 400 });
    }

    let row: Record<string, unknown>;
    try { row = record(await dependencies.read(season.year)); }
    catch { return Response.json({ error: 'Unable to read current results. Nothing was saved; retry.' }, { status: 503 }); }

    const merged = { ...record(row.entry), ...entry };
    // Adding an empty map to a legacy row would switch it to explicit mode and hide reviewed results.
    const mergedSettled = Object.hasOwn(row, 'settled') || Object.keys(settled).length
        ? { ...record(row.settled), ...settled } as Record<string, boolean>
        : undefined;
    try {
        await dependencies.write(merged, mergedSettled, season.year);
    } catch {
        return Response.json({ error: 'Unable to save results. Retry.' }, { status: 503 });
    }
    return Response.json({ success: true, entry: merged, settled: mergedSettled ?? null });
}
