import data from '../../../../../data';
import { handleResultsPatch } from '../../../../../data/results-handler';
import { parseSeasonYear } from '../../../../../data/seasons';

export async function PATCH(req: Request, { params }: { params: Promise<{ year: string }> }) {
    const year = parseSeasonYear((await params).year);
    if (!year) return Response.json({ error: 'Invalid year parameter' }, { status: 400 });
    return handleResultsPatch(req, year, { read: data.getWinningEntry, write: (entry, settled, y) => data.createWinningEntry(entry, y, settled) });
}
