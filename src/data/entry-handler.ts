import { entryState, getSeason, type Season } from './seasons';
import { record, validateEntry } from './entry-validation';

type Dependencies = {
    save: (entry: Record<string, unknown>, year: number) => Promise<number>;
    season?: (year: unknown) => Season | undefined;
    now?: () => number;
};

export async function handleEntryRequest(req: Request, dependencies: Dependencies): Promise<Response> {
    let body: Record<string, unknown>;
    try { body = record(await req.json()); }
    catch { return Response.json({ error: 'Request must contain valid JSON.' }, { status: 400 }); }
    const season = (dependencies.season ?? getSeason)(body.year);
    if (!season) return Response.json({ error: 'Select a supported season year.' }, { status: 400 });
    const { entry, errors } = validateEntry(body.entry, season);
    if (Object.keys(errors).length) return Response.json({ error: 'Please fix the highlighted answers.', errors }, { status: 400 });
    if (entryState(season, (dependencies.now ?? Date.now)()) !== 'open') {
        return Response.json({ error: `Entries for ${season.year} are closed.` }, { status: 409 });
    }
    try {
        const entryId = await dependencies.save(entry, season.year);
        return Response.json({ success: true, entryId, year: season.year }, { status: 201 });
    } catch {
        return Response.json({ error: 'Unable to confirm your save. Your answers are still here. Check the board before retrying.' }, { status: 503 });
    }
}
