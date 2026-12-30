// Drives the real request handler against an embedded Postgres (PGlite).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dispatch } from '@/server/app';
import { connectPglite, type Db, migrate, useDb } from '@/server/db';

let db: Db;

beforeAll(async () => {
    db = await migrate(await connectPglite());
    useDb(db);
});
afterAll(() => db.close());

let address = 0;

function client() {
    let cookie = '';
    const ip = `10.0.0.${++address}`;
    return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
        const response = await dispatch(
            new Request(`http://test/api/${path}`, {
                method,
                headers: {
                    'x-forwarded-for': ip,
                    ...(cookie && { cookie }),
                    ...(method !== 'GET' && { 'content-type': 'application/json' }),
                    ...headers,
                },
                body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
            }),
        );
        const set = response.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0];
        return { status: response.status, cookie: set, ...(await response.json()) };
    };
}

async function person(name: string) {
    const call = client();
    const made = await call('POST', 'auth/register', { name, email: `${name.toLowerCase()}@example.com`, password: 'long enough' });
    expect(made.status).toBe(201);
    return Object.assign(call, { id: made.data._id as string });
}

describe('database', () => {
    it('creates its tables in the taskflow schema and nothing in public', async () => {
        const rows = await db.query(
            `select table_schema, count(*)::int as n from information_schema.tables
             where table_schema in ('public', 'taskflow') group by table_schema`,
        );
        expect(rows).toEqual([{ table_schema: 'taskflow', n: 11 }]);
        await migrate(db);
    });
});

describe('accounts', () => {
    it('registers once per email, keeps a server session and signs out', async () => {
        const ada = client();
        const made = await ada('POST', 'auth/register', { name: 'Ada', email: 'Ada@Example.com', password: 'long enough' });
        expect(made.cookie).toContain('HttpOnly');
        expect(made.cookie).toContain('SameSite=Lax');
        expect((await client()('POST', 'auth/register', { name: 'A', email: 'ada@example.com', password: 'long enough' })).status).toBe(409);
        expect((await ada('GET', 'me')).data.email).toBe('ada@example.com');
        const [stored] = await db.query(`select password_hash from taskflow.users where email = 'ada@example.com'`);
        expect(stored.password_hash).toMatch(/^scrypt\$/);
        await ada('POST', 'auth/logout');
        expect((await ada('GET', 'me')).data).toBeNull();
        expect((await ada('GET', 'overview')).status).toBe(401);
        expect((await ada('POST', 'auth/login', { email: 'ADA@example.com', password: 'long enough' })).status).toBe(201);
    });

    it('validates input and limits password guessing across instances', async () => {
        const who = client();
        expect((await who('POST', 'auth/register', { name: 'x', email: 'nope', password: 'long enough' })).status).toBe(400);
        expect((await who('POST', 'auth/register', { name: 'x', email: 'x@example.com', password: 'short' })).status).toBe(400);
        for (let i = 0; i < 8; i += 1) expect((await who('POST', 'auth/login', { email: 'guess@example.com', password: 'wrong' })).status).toBe(401);
        expect((await who('POST', 'auth/login', { email: 'guess@example.com', password: 'wrong' })).status).toBe(429);
    });

    it('refuses writes from other sites', async () => {
        const eve = await person('Eve');
        expect((await eve('POST', 'projects', { name: 'x' }, { origin: 'http://evil.example' })).status).toBe(403);
        expect((await eve('POST', 'projects', { name: 'x' }, { 'content-type': 'text/plain' })).status).toBe(415);
    });
});

describe('recovery codes', () => {
    it('sets a new password once and ends other sessions', async () => {
        const kim = await person('Kim');
        expect((await kim('GET', 'me')).data.hasRecoveryCode).toBe(false);
        expect((await kim('POST', 'me/recovery-code', { password: 'not mine' })).status).toBe(400);
        const { code } = (await kim('POST', 'me/recovery-code', { password: 'long enough' })).data;
        expect(code).toMatch(/^([A-Z2-9]{4} ){3}[A-Z2-9]{4}$/);
        const [stored] = await db.query(`select recovery_hash from taskflow.users where email = 'kim@example.com'`);
        expect(stored.recovery_hash).not.toContain(code.slice(0, 4));
        expect((await kim('GET', 'me')).data.hasRecoveryCode).toBe(true);

        const other = client();
        const attempt = { email: 'Kim@example.com', code: code.toLowerCase(), password: 'brand new one' };
        expect((await other('POST', 'auth/recover', { ...attempt, code: 'AAAA AAAA AAAA AAAA' })).status).toBe(401);
        expect((await other('POST', 'auth/recover', { ...attempt, password: 'short' })).status).toBe(400);
        expect((await other('POST', 'auth/recover', attempt)).status).toBe(201);
        expect((await other('GET', 'me')).data.email).toBe('kim@example.com');
        expect((await kim('GET', 'me')).data).toBeNull();
        expect((await client()('POST', 'auth/recover', attempt)).status).toBe(401);
        expect((await client()('POST', 'auth/login', { email: 'kim@example.com', password: 'brand new one' })).status).toBe(201);
    });
});

describe('work', () => {
    it('creates, updates, reorders and counts tasks', async () => {
        const bo = await person('Bo');
        const project = (await bo('POST', 'projects', { name: 'Big launch' })).data;
        expect(project.key).toBe('BL');
        const add = async (title: string) => (await bo('POST', `projects/${project._id}/tasks`, { title, tags: ['x'], subtasks: [{ title: 'step' }] })).data;
        const first = await add('first');
        const second = await add('second');
        expect(second).toMatchObject({ number: 2, order: 1, tags: ['x'], subtasks: [{ title: 'step', completed: false }] });

        const done = (await bo('PATCH', `tasks/${first._id}`, { status: 'done', dueDate: '2026-03-02' })).data;
        expect(done).toMatchObject({ status: 'done', dueDate: '2026-03-02', title: 'first', subtasks: [{ title: 'step', completed: false }] });
        expect(done.completedAt).toBeTruthy();

        await bo('PUT', `projects/${project._id}/board`, { taskId: second._id, status: 'done', index: 0 });
        const { tasks } = (await bo('GET', `projects/${project._id}`)).data;
        expect(tasks.sort((a: { order: number }, b: { order: number }) => a.order - b.order).map((t: { title: string }) => t.title)).toEqual(['second', 'first']);
        expect((await bo('PATCH', `tasks/${first._id}`, { status: 'completed' })).status).toBe(400);
        expect((await bo('PATCH', `tasks/${first._id}`, { assignee: '999999' })).status).toBe(400);
    });

    it('keeps accounts apart', async () => {
        const owner = await person('Cy');
        const other = await person('Di');
        const project = (await owner('POST', 'projects', { name: 'Private' })).data;
        const task = (await owner('POST', `projects/${project._id}/tasks`, { title: 'mine' })).data;
        expect((await other('GET', `projects/${project._id}`)).status).toBe(404);
        expect((await other('GET', `projects/${project._id}/version`)).status).toBe(404);
        expect((await other('GET', `tasks/${task._id}`)).status).toBe(404);
        expect((await other('PATCH', `tasks/${task._id}`, { title: 'stolen' })).status).toBe(404);
        expect((await other('POST', `tasks/${task._id}/comments`, { body: 'hi' })).status).toBe(404);
        expect((await other('DELETE', `projects/${project._id}`)).status).toBe(404);
        expect((await other('GET', 'overview')).data).toMatchObject({ projects: [], tasks: [], activity: [] });
        expect((await client()('GET', `projects/${project._id}`)).status).toBe(401);
    });

    it('shares a project by invite link and enforces each role', async () => {
        const owner = await person('Fay');
        const viewer = await person('Gus');
        const stranger = await person('Hal');
        const project = (await owner('POST', 'projects', { name: 'Shared' })).data;
        const task = (await owner('POST', `projects/${project._id}/tasks`, { title: 'ours' })).data;

        const { token } = (await owner('POST', `projects/${project._id}/invites`, { email: 'gus@example.com', role: 'viewer' })).data;
        expect((await client()('GET', `invites/${token}`)).data).toMatchObject({ project: 'Shared', role: 'viewer', locked: true });
        expect((await stranger('POST', `invites/${token}/accept`)).status).toBe(403);
        expect((await viewer('POST', `invites/${token}/accept`)).data.project).toBe(project._id);
        expect((await viewer('POST', `invites/${token}/accept`)).status).toBe(404);

        expect((await viewer('GET', `projects/${project._id}`)).data.invites).toEqual([]);
        // A viewer sees their own address only; the owner sees everyone's.
        const emails = async (who: typeof owner, path: string) => {
            const { data } = await who('GET', path);
            return (data.members ?? data.projects[0].members).map((m: { email: string }) => m.email);
        };
        expect(await emails(viewer, `projects/${project._id}`)).toEqual(['', 'gus@example.com']);
        expect(await emails(viewer, 'overview')).toEqual(['', 'gus@example.com']);
        expect(await emails(owner, `projects/${project._id}`)).toEqual(['fay@example.com', 'gus@example.com']);
        expect((await viewer('PATCH', `tasks/${task._id}`, { title: 'no' })).status).toBe(403);
        expect((await viewer('POST', `projects/${project._id}/tasks`, { title: 'no' })).status).toBe(403);
        expect((await viewer('POST', `tasks/${task._id}/comments`, { body: 'Looks good' })).status).toBe(201);
        expect((await owner('GET', 'notifications')).data[0].title).toContain('commented');

        await owner('PATCH', `projects/${project._id}/members/${viewer.id}`, { role: 'member' });
        expect((await viewer('PATCH', `tasks/${task._id}`, { title: 'yes' })).status).toBe(200);
        expect((await viewer('PATCH', `projects/${project._id}`, { name: 'no' })).status).toBe(403);
        await owner('PATCH', `projects/${project._id}/members/${viewer.id}`, { role: 'admin' });
        expect((await viewer('PATCH', `projects/${project._id}/members/${owner.id}`, { role: 'member' })).status).toBe(403);
        expect((await viewer('DELETE', `projects/${project._id}`)).status).toBe(403);
        expect((await owner('DELETE', `projects/${project._id}/members/${owner.id}`)).status).toBe(400);

        await owner('PATCH', `tasks/${task._id}`, { assignee: viewer.id });
        await owner('DELETE', `projects/${project._id}/members/${viewer.id}`);
        expect((await viewer('GET', `projects/${project._id}`)).status).toBe(404);
        expect((await owner('GET', `tasks/${task._id}`)).data.task.assignee).toBeNull();
    });

    it('adds example data only to an empty workspace and passes projects on when an owner leaves', async () => {
        const ivy = await person('Ivy');
        const jo = await person('Jo');
        expect((await ivy('POST', 'example', { today: '2026-03-02' })).status).toBe(201);
        expect((await ivy('POST', 'example', { today: '2026-03-02' })).status).toBe(400);
        const { projects, tasks } = (await ivy('GET', 'overview')).data;
        expect(projects).toHaveLength(3);
        expect(tasks).toHaveLength(18);
        expect((await ivy('POST', `projects/${projects[0]._id}/invites`, { role: 'member' })).status).toBe(400);
        const { token } = (await ivy('POST', `projects/${projects[0]._id}/invites`, { email: 'jo@example.com', role: 'member' })).data;
        await jo('POST', `invites/${token}/accept`);
        expect((await ivy('GET', 'me/export')).data.projects).toHaveLength(3);
        expect((await ivy('DELETE', 'me', { password: 'wrong one' })).status).toBe(400);
        expect((await ivy('DELETE', 'me', { password: 'long enough' })).status).toBe(200);
        const left = (await jo('GET', 'overview')).data.projects;
        expect(left).toHaveLength(1);
        expect(left[0].role).toBe('owner');
    });
});
