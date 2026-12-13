/**
 * Memoization utility with LRU cache
 */
export class LRUCache<K, V> {
    private maxSize: number;
    private cache = new Map<K, V>();

    constructor(maxSize: number = 100) {
        this.maxSize = maxSize;
    }

    get(key: K): V | undefined {
        if (this.cache.has(key)) {
            // Move to end (most recently used)
            const value = this.cache.get(key)!;
            this.cache.delete(key);
            this.cache.set(key, value);
            return value;
        }
        return undefined;
    }

    set(key: K, value: V): void {
        if (this.cache.has(key)) {
            this.cache.delete(key);
        } else if (this.cache.size >= this.maxSize) {
            // Remove least recently used (first item)
            const firstKey = this.cache.keys().next().value;
            if (firstKey !== undefined) {
                this.cache.delete(firstKey);
            }
        }
        this.cache.set(key, value);
    }

    clear(): void {
        this.cache.clear();
    }

    size(): number {
        return this.cache.size;
    }
}

/**
 * Wrapper to distinguish "not cached" from "cached undefined"
 */
interface CacheEntry<T> {
    value: T;
}

/**
 * Memoize function with LRU cache
 */
export function memoizeWithLRU<T extends (...args: any[]) => any>(
    fn: T,
    maxSize: number = 100,
    getKey?: (...args: Parameters<T>) => string
): T {
    const cache = new LRUCache<string, CacheEntry<ReturnType<T>>>(maxSize);
    
    return ((...args: Parameters<T>): ReturnType<T> => {
        const key = getKey ? getKey(...args) : JSON.stringify(args);
        
        const cached = cache.get(key);
        if (cached === undefined) {
            const result = fn(...args) as ReturnType<T>;
            cache.set(key, { value: result });
            return result;
        }
        
        return cached.value;
    }) as T;
}