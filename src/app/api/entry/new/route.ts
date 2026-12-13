import data from '../../../../data';
import { handleEntryRequest } from '../../../../data/entry-handler';

export async function POST(req: Request) {
    return handleEntryRequest(req, { save: data.createEntry });
}
