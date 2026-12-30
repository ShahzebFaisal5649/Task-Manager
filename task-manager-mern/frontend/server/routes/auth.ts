import { EMAIL_PATTERN, InputError, text } from '@/lib/validate';
import { selfUser } from '../access';
import { endSession, route, sessionHash, startSession } from '../http';
import { randomBytes } from 'node:crypto';
import { fail, hashPassword, rateLimit, tokenHash, verifyPassword } from '../security';

function password(value: unknown) {
    if (typeof value !== 'string' || value.length < 8) throw new InputError('Use a password with at least 8 characters.');
    if (value.length > 128) throw new InputError('Password must be at most 128 characters.');
    return value;
}

function email(value: unknown) {
    const out = text(value, 'Email', 120, true).toLowerCase();
    if (!EMAIL_PATTERN.test(out)) throw new InputError('Please enter a valid email address');
    return out;
}

export const COLORS = ['#5b3df5', '#0e7286', '#1f7a4d', '#9a5b00', '#c22f42', '#96297f', '#444854', '#2558c9'];

route('POST', 'auth/register', async (ctx) => {
    await rateLimit(ctx.db.query, `register:${ctx.ip}`, 20, 3600);
    const name = text(ctx.body.name, 'Name', 50, true);
    const address = email(ctx.body.email);
    const hash = await hashPassword(password(ctx.body.password));
    const [user] = await ctx.db.query(
        `insert into taskflow.users (name, email, password_hash, color) values ($1, $2, $3, $4)
         on conflict (email) do nothing returning *`,
        [name, address, hash, COLORS[Math.floor(Math.random() * COLORS.length)]],
    );
    if (!user) fail(409, 'An account with this email already exists');
    await startSession(ctx, user.id);
    return selfUser(user);
}, { open: true });

// Compared against when the email is unknown, so both failures take the same time.
let decoy: Promise<string> | undefined;

route('POST', 'auth/login', async (ctx) => {
    const address = text(ctx.body.email, 'Email', 120, true).toLowerCase();
    const given = typeof ctx.body.password === 'string' ? ctx.body.password.slice(0, 128) : '';
    await rateLimit(ctx.db.query, `login-ip:${ctx.ip}`, 40, 900);
    // The tight limit is per address and network, so a stranger guessing at your address does not lock you out.
    // The wide one still slows guessing spread over many networks.
    await rateLimit(ctx.db.query, `login:${address}:${ctx.ip}`, 8, 900);
    await rateLimit(ctx.db.query, `login:${address}`, 200, 900);
    const [user] = await ctx.db.query('select * from taskflow.users where email = $1', [address]);
    decoy ??= hashPassword('a password nobody has');
    const right = await verifyPassword(given, user?.password_hash ?? (await decoy));
    if (!user || !right) fail(401, 'Wrong email or password');
    await startSession(ctx, user.id);
    return selfUser(user);
}, { open: true });

// 32 characters without the look-alikes 0/O and 1/I, so 16 of them give 80 bits.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeHash = (code: string) => tokenHash(code.replace(/[\s-]/g, '').toUpperCase());

route('POST', 'me/recovery-code', async (ctx) => {
    await rateLimit(ctx.db.query, `password:${ctx.user.id}`, 8, 900);
    if (!(await verifyPassword(String(ctx.body.password ?? '').slice(0, 128), ctx.user.password_hash))) fail(400, 'Your password is not right.');
    const code = [...randomBytes(16)].map((byte) => CODE_LETTERS[byte % 32]).join('');
    await ctx.db.query('update taskflow.users set recovery_hash = $2 where id = $1', [ctx.user.id, codeHash(code)]);
    return { code: code.match(/.{4}/g)!.join(' ') };
});

/** No email is sent: a code made earlier in Settings sets a new password, once. */
route('POST', 'auth/recover', async (ctx) => {
    await rateLimit(ctx.db.query, `recover:${ctx.ip}`, 10, 3600);
    const address = text(ctx.body.email, 'Email', 120, true).toLowerCase();
    const code = text(ctx.body.code, 'Recovery code', 64, true);
    const hash = await hashPassword(password(ctx.body.password));
    // One statement claims the code, so two requests cannot both use it.
    const [user] = await ctx.db.query(
        'update taskflow.users set password_hash = $3, recovery_hash = null where email = $1 and recovery_hash = $2 returning *',
        [address, codeHash(code), hash],
    );
    if (!user) fail(401, 'That email and recovery code do not match.');
    await ctx.db.query('delete from taskflow.sessions where user_id = $1', [user.id]);
    await startSession(ctx, user.id);
    return selfUser(user);
}, { open: true });

route('POST', 'auth/logout', async (ctx) => {
    await endSession(ctx);
}, { open: true });

/** Answers null rather than an error for visitors, so public pages stay quiet. */
route('GET', 'me', async (ctx) => (ctx.user ? selfUser(ctx.user) : null), { open: true });

route('PATCH', 'me', async (ctx) => {
    const name = text(ctx.body.name ?? ctx.user.name, 'Name', 50, true);
    const title = text(ctx.body.title ?? ctx.user.title, 'Job title', 60);
    const color = COLORS.includes(ctx.body.color as string) ? (ctx.body.color as string) : ctx.user.color;
    const [user] = await ctx.db.query('update taskflow.users set name = $2, title = $3, color = $4 where id = $1 returning *', [
        ctx.user.id, name, title, color,
    ]);
    return selfUser(user);
});

route('POST', 'me/password', async (ctx) => {
    await rateLimit(ctx.db.query, `password:${ctx.user.id}`, 8, 900);
    if (!(await verifyPassword(String(ctx.body.current ?? ''), ctx.user.password_hash))) {
        fail(400, 'Your current password is not right.');
    }
    const hash = await hashPassword(password(ctx.body.next));
    await ctx.db.query('update taskflow.users set password_hash = $2 where id = $1', [ctx.user.id, hash]);
    // Every other device has to sign in again.
    await ctx.db.query('delete from taskflow.sessions where user_id = $1 and token_hash <> $2', [ctx.user.id, sessionHash(ctx)]);
});

route('POST', 'me/signout-others', async (ctx) => {
    const gone = await ctx.db.query(
        'delete from taskflow.sessions where user_id = $1 and token_hash <> $2 returning token_hash',
        [ctx.user.id, sessionHash(ctx)],
    );
    return { ended: gone.length };
});

route('DELETE', 'me', async (ctx) => {
    await rateLimit(ctx.db.query, `password:${ctx.user.id}`, 8, 900);
    if (!(await verifyPassword(String(ctx.body.password ?? ''), ctx.user.password_hash))) fail(400, 'Your password is not right.');
    await ctx.db.tx(async (q) => {
        const owned = await q(`select project_id from taskflow.members where user_id = $1 and role = 'owner'`, [ctx.user.id]);
        for (const { project_id } of owned) {
            const others = await q(
                `select user_id, role from taskflow.members where project_id = $1 and user_id <> $2
                 order by case role when 'owner' then 0 when 'admin' then 1 when 'member' then 2 else 3 end, joined_at`,
                [project_id, ctx.user.id],
            );
            // A shared project passes to the most senior person left; a private one goes with the account.
            if (!others.length) await q('delete from taskflow.projects where id = $1', [project_id]);
            else if (others[0].role !== 'owner') {
                await q(`update taskflow.members set role = 'owner' where project_id = $1 and user_id = $2`, [project_id, others[0].user_id]);
            }
        }
        await q('delete from taskflow.users where id = $1', [ctx.user.id]);
    });
    await endSession(ctx);
});
