import data from '../../../../data';
import { parseSeasonYear } from '../../../../data/seasons';

export async function GET(_req: Request, { params }: { params: Promise<{ year: string }> }) {
    const year = parseSeasonYear((await params).year);
    if (!year) return Response.json({ error: 'Invalid year parameter' }, { status: 400 });
    try {
        const result = await data.getWinningEntry(year);
        return Response.json(result ?? null, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
        return Response.json({ error: 'Unable to read results. Please retry.' }, { status: 503 });
    }
}
