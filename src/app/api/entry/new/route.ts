import DatabaseService from '../../../../data/database-service';
import { handleEntryRequest } from '../../../../data/entry-handler';

export async function POST(req: Request) {
    return handleEntryRequest(req, { save: DatabaseService.createEntry });
}
