import { PutCommand, ScanCommand, type DynamoDBDocument } from '@aws-sdk/lib-dynamodb';

export async function readAllEntries(client: Pick<DynamoDBDocument, 'send'>, table: string, year: number) {
    const entries: Record<string, unknown>[] = [];
    let cursor: Record<string, unknown> | undefined;
    do {
        const page = await client.send(new ScanCommand({
            TableName: table, FilterExpression: 'yearKey = :y',
            ExpressionAttributeValues: { ':y': year }, ExclusiveStartKey: cursor,
            ConsistentRead: true,
        }));
        entries.push(...(page.Items ?? []));
        cursor = page.LastEvaluatedKey;
    } while (cursor && Object.keys(cursor).length);
    return entries;
}

export async function createUniqueEntry(
    client: Pick<DynamoDBDocument, 'send'>, table: string, entry: Record<string, unknown>,
    year: number, nextId: () => number,
): Promise<number> {
    for (let attempt = 0; attempt < 5; attempt++) {
        const id = nextId();
        const timestamp = new Date().toISOString();
        try {
            await client.send(new PutCommand({
                TableName: table,
                Item: { id, yearKey: year, entry, createdAt: timestamp, updatedAt: timestamp },
                ConditionExpression: 'attribute_not_exists(id)',
            }));
            return id;
        } catch (error) {
            if (!(error instanceof Error) || error.name !== 'ConditionalCheckFailedException') throw error;
        }
    }
    throw new Error('Unable to allocate an entry ID.');
}
