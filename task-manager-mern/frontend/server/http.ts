import { InputError } from '@/lib/validate';
import { type Db, getDb, NotConfigured, type Row } from './db';
import { fail, HttpError, newToken, tokenHash } from './security';

export const COOKIE = 'tf_session';
const SESSION_DAYS = 30;

export interface Ctx {
    db: Db;
    request: Request;
    url: URL;
    params: string[];
    body: Record<string, unknown>;
    user: Row;
    ip: string;
    cookies: string[];
}

type Handler = (ctx: Ctx) => Promise<unknown>;
interface Route {
    method: string;
    pattern: RegExp;
    handler: Handler;
    open: boolean;
}

const routes: Route[] = [];

/** `route('GET', 'projects/:id', fn)`. Every route needs a signed-in user unless marked open. */
export function route(method: string, path: string, handler: Handler, options: { open?: boolean } = {}) {
    const pattern = new RegExp(`^${path.replace(/:token/g, '([A-Za-z0-9_-]{20,100})').replace(/:\w+/g, '(\\d{1,9})')}$`);
    routes.push({ method, pattern, handler, open: options.open ?? false });
}

const readCookie = (request: Request, name: string) =>
    request.headers
        .get('cookie')
        ?.split(';')
        .map((part) => part.trim().split('='))
        .find(([key]) => key === name)?.[1];

const secure = (ctx: { url: URL; request: Request }) =>
    ctx.request.headers.get('x-forwarded-proto') === 'https' || ctx.url.protocol === 'https:';

const cookie = (ctx: Ctx, value: string, maxAge: number) =>
    `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure(ctx) ? '; Secure' : ''}`;

export async function startSession(ctx: Ctx, userId: number) {
    const token = newToken();
    await ctx.db.query('delete from taskflow.sessions where expires_at < now()');
    await ctx.db.query(
        `insert into taskflow.sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))`,
        [tokenHash(token), userId, SESSION_DAYS],
    );
    ctx.cookies.push(cookie(ctx, token, SESSION_DAYS * 86_400));
}

export async function endSession(ctx: Ctx) {
    const token = readCookie(ctx.request, COOKIE);
    if (token) await ctx.db.query('delete from taskflow.sessions where token_hash = $1', [tokenHash(token)]);
    ctx.cookies.push(cookie(ctx, '', 0));
}

export const sessionHash = (ctx: Ctx) => tokenHash(readCookie(ctx.request, COOKIE) ?? '');

async function currentUser(db: Db, request: Request) {
    const token = readCookie(request, COOKIE);
    if (!token) return undefined;
    const [user] = await db.query(
        `select u.* from taskflow.sessions s join taskflow.users u on u.id = s.user_id
         where s.token_hash = $1 and s.expires_at > now()`,
        [tokenHash(token)],
    );
    return user;
}

/** Refuses writes that another website could send with the visitor's cookie. */
function sameOrigin(request: Request, url: URL) {
    const origin = request.headers.get('origin');
    if (origin) {
        const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host;
        const from = URL.canParse(origin) ? new URL(origin).host : null;
        if (from !== host) fail(403, 'This request came from another site.');
    }
    if (!request.headers.get('content-type')?.startsWith('application/json')) fail(415, 'Send JSON.');
}

async function readBody(request: Request) {
    const text = await request.text();
    if (text.length > 100_000) fail(413, 'That request is too large.');
    if (!text) return {};
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        fail(400, 'Expected a JSON object');
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Expected a JSON object');
    return data as Record<string, unknown>;
}

export async function dispatch(request: Request): Promise<Response> {
    const cookies: string[] = [];
    const reply = (payload: unknown, status: number) => {
        const headers = new Headers({ 'Cache-Control': 'no-store' });
        for (const value of cookies) headers.append('Set-Cookie', value);
        return Response.json(payload, { status, headers });
    };
    try {
        const url = new URL(request.url);
        const path = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
        const matching = routes.filter((r) => r.pattern.test(path));
        if (!matching.length) fail(404, 'Not found');
        const found = matching.find((r) => r.method === request.method) ?? fail(405, 'Method not allowed');

        const write = request.method !== 'GET';
        if (write) sameOrigin(request, url);
        const db = await getDb();
        const user = await currentUser(db, request);
        if (!user && !found.open) fail(401, 'Not signed in');

        const ctx: Ctx = {
            db,
            request,
            url,
            params: found.pattern.exec(path)!.slice(1),
            body: write ? await readBody(request) : {},
            user: user!,
            ip: request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local',
            cookies,
        };
        const data = await found.handler(ctx);
        return reply({ success: true, data: data ?? null }, request.method === 'POST' ? 201 : 200);
    } catch (error) {
        if (error instanceof HttpError) return reply({ success: false, message: error.message }, error.status);
        if (error instanceof InputError) return reply({ success: false, message: error.message }, 400);
        if (error instanceof NotConfigured) {
            console.error(error.message);
            return reply({ success: false, message: error.message }, 503);
        }
        console.error(error);
        return reply({ success: false, message: 'Something went wrong on the server' }, 500);
    }
}
