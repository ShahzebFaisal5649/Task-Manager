/**
 * Slows down password guessing. Counts failed sign-ins per email in memory, so it
 * applies per server instance: a brake, not a substitute for a shared rate limiter.
 */
const WINDOW_MS = 15 * 60_000;
const LIMIT = 8;
const failures = new Map<string, { count: number; until: number }>();

export function blocked(key: string, now = Date.now()) {
    const entry = failures.get(key);
    if (entry && entry.until <= now) failures.delete(key);
    return (failures.get(key)?.count ?? 0) >= LIMIT;
}

export function failed(key: string, now = Date.now()) {
    if (failures.size > 5000) failures.clear();
    const entry = failures.get(key);
    if (entry && entry.until > now) entry.count += 1;
    else failures.set(key, { count: 1, until: now + WINDOW_MS });
}

export const succeeded = (key: string) => void failures.delete(key);
