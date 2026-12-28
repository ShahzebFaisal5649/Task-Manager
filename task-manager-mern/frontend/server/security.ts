import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Query } from './db';

const derive = (password: string, salt: Buffer, length: number) =>
    new Promise<Buffer>((resolve, reject) =>
        scrypt(password, salt, length, (error, key) => (error ? reject(error) : resolve(key))),
    );

export class HttpError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}
export const fail = (status: number, message: string): never => {
    throw new HttpError(status, message);
};

export async function hashPassword(password: string) {
    const salt = randomBytes(16);
    const key = await derive(password, salt, 64);
    return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string) {
    const [, salt, key] = stored.split('$');
    if (!key) return false;
    const expected = Buffer.from(key, 'base64');
    return timingSafeEqual(await derive(password, Buffer.from(salt, 'base64'), expected.length), expected);
}

export const newToken = () => randomBytes(32).toString('base64url');
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Counted in the database, so the limit holds across every server instance. */
export async function rateLimit(query: Query, key: string, limit: number, seconds: number) {
    const [row] = await query(
        `insert into taskflow.rate_limits as r (key, count, reset_at) values ($1, 1, now() + make_interval(secs => $2))
         on conflict (key) do update set
           count = case when r.reset_at < now() then 1 else r.count + 1 end,
           reset_at = case when r.reset_at < now() then excluded.reset_at else r.reset_at end
         returning count`,
        [tokenHash(key), seconds],
    );
    if (row.count > limit) fail(429, 'Too many attempts. Wait a few minutes and try again.');
}
