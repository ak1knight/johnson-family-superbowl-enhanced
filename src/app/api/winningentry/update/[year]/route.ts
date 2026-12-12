import data from '../../../../../data';
import { requireHost } from '../../../../../data/host-auth';
import { handleResultsPatch } from '../../../../../data/results-handler';
import { parseSeasonYear } from '../../../../../data/seasons';

export async function PATCH(req: Request, { params }: { params: Promise<{ year: string }> }) {
    const denied = requireHost(req);
    if (denied) return denied;
    const year = parseSeasonYear((await params).year);
    if (!year) return Response.json({ error: 'Invalid year parameter' }, { status: 400 });
    return handleResultsPatch(req, year, { read: data.getWinningEntry, write: (entry, settled, y) => data.createWinningEntry(entry, y, settled) });
}
