import { randomInt } from 'node:crypto';
import { getSeason } from './seasons';
import { createUniqueEntry, readAllEntries } from './entry-storage';
import { DynamoDBClient, DynamoDBClientConfig } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocument, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

// Constants for database configuration
const DYNAMODB_REGION = "us-west-1";
const SUPERBOWL_ENTRIES_TABLE = "SuperBowlEntries";
const WINNING_ENTRY_TABLE = "WinningEntry";
const BASE_YEAR = 2019; // Base year for calculating winning entry IDs

// Database client singleton with promise-based initialization to prevent race conditions
let dynamoClient: DynamoDBDocument | null = null;
let clientInitializationPromise: Promise<DynamoDBDocument> | null = null;

// Async version that handles concurrent initialization safely
const getDynamoDBClientAsync = async (): Promise<DynamoDBDocument> => {
    // Return immediately if client is already initialized
    if (dynamoClient) {
        return dynamoClient;
    }

    // If initialization is already in progress, wait for it to complete
    if (clientInitializationPromise) {
        return clientInitializationPromise;
    }

    // Start initialization - assign promise before starting async work to prevent race condition
    clientInitializationPromise = (async (): Promise<DynamoDBDocument> => {
        try {
            const options: DynamoDBClientConfig = {
                region: DYNAMODB_REGION,
            };

            const client = process.env.LOCAL_DYNAMO_DB_ENDPOINT
                ? new DynamoDBClient({
                    ...options,
                    endpoint: process.env.LOCAL_DYNAMO_DB_ENDPOINT
                })
                : new DynamoDBClient(options);

            dynamoClient = DynamoDBDocument.from(client);
            return dynamoClient;
        } catch (error) {
            // Clear the promise on error so next call can retry
            clientInitializationPromise = null;
            throw error;
        } finally {
            // Clear the promise after successful initialization
            if (dynamoClient) {
                clientInitializationPromise = null;
            }
        }
    })();

    return clientInitializationPromise;
};

// Helper function to calculate winning entry ID consistently
const calculateWinningEntryId = (year: number): string => {
    return String(year - BASE_YEAR);
};

// Helper function to validate year
const validateYear = (year: number): void => {
    if (!getSeason(year)) {
        throw new Error(`Unsupported season: ${year}`);
    }
};

// Helper function to validate entry ID
const validateEntryId = (entryId: number): void => {
    if (!entryId || entryId <= 0) {
        throw new Error(`Invalid entry ID: ${entryId}`);
    }
};

const apiCalls = {
    readEntries: async (year: number) => {
        try {
            validateYear(year);
            
            const client = await getDynamoDBClientAsync();
            return readAllEntries(client, SUPERBOWL_ENTRIES_TABLE, year);
        } catch (error) {
            console.error(`Error reading entries for year ${year}:`, error);
            throw new Error(`Failed to read entries for year ${year}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    },
    getEntry: async (entryId: number) => {
        try {
            validateEntryId(entryId);
            
            const client = await getDynamoDBClientAsync();
            const result = await client
                .send(new GetCommand({
                    TableName: SUPERBOWL_ENTRIES_TABLE,
                    Key: {
                        id: entryId
                    }
                }));

            return result;
        } catch (error) {
            console.error(`Error getting entry ${entryId}:`, error);
            throw new Error(`Failed to get entry ${entryId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    },
    updateEntry: async (entryId: number, entry: Record<string, unknown>) => {
        try {
            validateEntryId(entryId);
            
            if (!entry || Object.keys(entry).length === 0) {
                throw new Error('Entry data is required for update');
            }

            const client = await getDynamoDBClientAsync();
            await client.send(new UpdateCommand({
                TableName: SUPERBOWL_ENTRIES_TABLE,
                Key: {
                    id: entryId
                },
                UpdateExpression: "set entry = :e, updatedAt = :u",
                ExpressionAttributeValues: {
                    ":e": entry,
                    ":u": new Date().toISOString()
                }
            }));
        } catch (error) {
            console.error(`Error updating entry ${entryId}:`, error);
            throw new Error(`Failed to update entry ${entryId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    },
    createEntry: async (entry: Record<string, unknown>, year: number) => {
        validateYear(year);
        const client = await getDynamoDBClientAsync();
        return createUniqueEntry(client, SUPERBOWL_ENTRIES_TABLE, entry, year,
            () => Date.now() * 1000 + randomInt(1000));
    },
    createWinningEntry: async (entry: Record<string, unknown>, year: number, settled?: Record<string, boolean>) => {
        try {
            validateYear(year);
            
            if (!entry || Object.keys(entry).length === 0) {
                throw new Error('Winning entry data is required');
            }

            const client = await getDynamoDBClientAsync();
            await client.send(new UpdateCommand({
                TableName: WINNING_ENTRY_TABLE,
                Key: {
                    id: calculateWinningEntryId(year)
                },
                UpdateExpression: `set entry = :e, updatedAt = :u${settled ? ', settled = :s' : ''}`,
                ExpressionAttributeValues: {
                    ":e": entry,
                    ":u": new Date().toISOString(),
                    ...(settled ? { ":s": settled } : {}),
                }
            }));
        } catch (error) {
            console.error(`Error creating winning entry for year ${year}:`, error);
            throw new Error(`Failed to create winning entry for year ${year}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    },
    getWinningEntry: async (year: number) => {
        try {
            validateYear(year);
            
            const client = await getDynamoDBClientAsync();
            const { Item } = await client
                .send(new GetCommand({
                    TableName: WINNING_ENTRY_TABLE,
                    Key: {
                        id: calculateWinningEntryId(year)
                    }
                }));

            return Item;
        } catch (error) {
            console.error(`Error getting winning entry for year ${year}:`, error);
            throw new Error(`Failed to get winning entry for year ${year}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
};
export default apiCalls;