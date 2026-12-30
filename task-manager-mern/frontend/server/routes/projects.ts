import { EMAIL_PATTERN, InputError, projectFields, text } from '@/lib/validate';
import { log, notify, project, publicUser, RANK, type Role, toProject, touch, toTask } from '../access';
import type { Query, Row } from '../db';
import { route } from '../http';
import { fail, newToken, rateLimit, tokenHash } from '../security';

const MINE = `select project_id from taskflow.members where user_id = $1`;

export const TASK_COLUMNS = `t.*, (select count(*) from taskflow.comments c where c.task_id = t.id) as comments`;

const people = async (query: Query, projectIds: number[]) =>
    query(
        `select m.project_id, m.role, u.id, u.name, u.email, u.title, u.color from taskflow.members m
         join taskflow.users u on u.id = m.user_id where m.project_id = any($1::int[]) order by m.joined_at, u.id`,
        [projectIds],
    );

/** Addresses are shown to the people who manage a project, and to their owner. */
const toMember = (row: Row, viewerRole: Role, viewerId: number) => ({
    ...publicUser(row),
    email: RANK[viewerRole] >= RANK.admin || row.id === viewerId ? (row.email as string) : '',
    role: row.role as Role,
});

const toActivity = (a: Row) => ({
    _id: String(a.id),
    project: String(a.project_id),
    task: a.task_id ? String(a.task_id) : null,
    who: (a.name as string | null) ?? 'A former member',
    color: (a.color as string | null) ?? '#44536b',
    text: a.text as string,
    at: a.created_at as string,
});

const activity = (query: Query, where: string, params: unknown[], limit: number) =>
    query(
        `select a.*, u.name, u.color from taskflow.activity a left join taskflow.users u on u.id = a.user_id
         where ${where} order by a.id desc limit ${limit}`,
        params,
    );

/** Everything the home, my tasks, calendar, insights and search screens are built from. */
route('GET', 'overview', async (ctx) => {
    const me = [ctx.user.id];
    const projects = await ctx.db.query(
        `select p.*, m.role from taskflow.projects p join taskflow.members m on m.project_id = p.id
         where m.user_id = $1 order by p.created_at desc, p.id desc`,
        me,
    );
    const ids = projects.map((p) => p.id);
    const [tasks, members, recent, unread] = await Promise.all([
        ctx.db.query(`select ${TASK_COLUMNS} from taskflow.tasks t where t.project_id in (${MINE}) order by t.id desc limit 2000`, me),
        people(ctx.db.query, ids),
        activity(ctx.db.query, `a.project_id in (${MINE})`, me, 25),
        ctx.db.query('select count(*) as n from taskflow.notifications where user_id = $1 and read_at is null', me),
    ]);
    return {
        projects: projects.map((p) => ({
            ...toProject(p),
            members: members.filter((m) => m.project_id === p.id).map((m) => toMember(m, p.role, ctx.user.id)),
        })),
        tasks: tasks.map(toTask),
        activity: recent.map(toActivity),
        unread: Number(unread[0].n),
    };
});

const keyFrom = (name: string) => {
    const words = name.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
    const key = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '');
    return key.slice(0, 4) || 'TASK';
};

export async function createProject(query: Query, userId: number, fields: { name: string; description?: string; color?: string }) {
    const [row] = await query(
        'insert into taskflow.projects (name, description, color, key) values ($1, $2, $3, $4) returning *',
        [fields.name, fields.description ?? '', fields.color ?? '#5b3df5', keyFrom(fields.name)],
    );
    await query(`insert into taskflow.members (project_id, user_id, role) values ($1, $2, 'owner')`, [row.id, userId]);
    await log(query, row.id, null, userId, 'created the project');
    return { ...row, id: row.id as number, role: 'owner' };
}

route('POST', 'projects', async (ctx) => {
    await rateLimit(ctx.db.query, `project:${ctx.user.id}`, 60, 3600);
    const fields = projectFields(ctx.body);
    return ctx.db.tx(async (q) => toProject(await createProject(q, ctx.user.id, { ...fields, name: fields.name! })));
});

route('GET', 'projects/:id', async (ctx) => {
    const row = await project(ctx, ctx.params[0]);
    const [tasks, members, recent, invites] = await Promise.all([
        ctx.db.query(`select ${TASK_COLUMNS} from taskflow.tasks t where t.project_id = $1 order by t.position, t.id desc`, [row.id]),
        people(ctx.db.query, [row.id]),
        activity(ctx.db.query, 'a.project_id = $1', [row.id], 60),
        RANK[row.role as Role] >= RANK.admin
            ? ctx.db.query(
                  'select id, email, role, expires_at from taskflow.invites where project_id = $1 and expires_at > now() order by id desc',
                  [row.id],
              )
            : Promise.resolve([] as Row[]),
    ]);
    return {
        project: toProject(row),
        tasks: tasks.map(toTask),
        members: members.map((m) => toMember(m, row.role as Role, ctx.user.id)),
        activity: recent.map(toActivity),
        invites: invites.map((i) => ({ _id: String(i.id), email: i.email, role: i.role, expiresAt: i.expires_at })),
    };
});

/** Polled by open boards: a single small query says whether anything changed. */
route('GET', 'projects/:id/version', async (ctx) => ({ version: (await project(ctx, ctx.params[0])).version }));

route('PATCH', 'projects/:id', async (ctx) => {
    const row = await project(ctx, ctx.params[0], 'admin');
    const fields = projectFields(ctx.body, true);
    const archived = typeof ctx.body.archived === 'boolean' ? ctx.body.archived : row.archived;
    const [next] = await ctx.db.query(
        `update taskflow.projects set name = $2, description = $3, color = $4, archived = $5, version = version + 1
         where id = $1 returning *`,
        [row.id, fields.name ?? row.name, fields.description ?? row.description, fields.color ?? row.color, archived],
    );
    await log(ctx.db.query, row.id, null, ctx.user.id, archived !== row.archived ? (archived ? 'archived the project' : 'restored the project') : 'updated the project details');
    return toProject({ ...next, role: row.role });
});

route('DELETE', 'projects/:id', async (ctx) => {
    const row = await project(ctx, ctx.params[0], 'owner');
    await ctx.db.query('delete from taskflow.projects where id = $1', [row.id]);
});

/* ---------- Team ---------- */

const ROLES = ['admin', 'member', 'viewer'];

route('POST', 'projects/:id/invites', async (ctx) => {
    const row = await project(ctx, ctx.params[0], 'admin');
    await rateLimit(ctx.db.query, `invite:${ctx.user.id}`, 30, 3600);
    const role = ROLES.includes(ctx.body.role as string) ? (ctx.body.role as string) : 'member';
    const email = text(ctx.body.email, 'Email', 120, true).toLowerCase();
    if (!EMAIL_PATTERN.test(email)) throw new InputError('Please enter a valid email address');
    const token = newToken();
    await ctx.db.query(
        `insert into taskflow.invites (project_id, token_hash, email, role, created_by, expires_at)
         values ($1, $2, $3, $4, $5, now() + interval '7 days')`,
        [row.id, tokenHash(token), email, role, ctx.user.id],
    );
    // No email is sent: the person inviting passes the link on themselves.
    return { token };
});

route('DELETE', 'projects/:id/invites/:invite', async (ctx) => {
    const row = await project(ctx, ctx.params[0], 'admin');
    const gone = await ctx.db.query('delete from taskflow.invites where id = $1 and project_id = $2 returning id', [Number(ctx.params[1]), row.id]);
    if (!gone.length) fail(404, 'Invitation not found');
});

async function openInvite(query: Query, token: string) {
    const [invite] = await query(
        `select i.*, p.name as project_name, p.color, u.name as inviter from taskflow.invites i
         join taskflow.projects p on p.id = i.project_id left join taskflow.users u on u.id = i.created_by
         where i.token_hash = $1 and i.expires_at > now()`,
        [tokenHash(token)],
    );
    return invite ?? fail(404, 'This invitation has expired or was withdrawn.');
}

route('GET', 'invites/:token', async (ctx) => {
    await rateLimit(ctx.db.query, `invite-look:${ctx.ip}`, 60, 900);
    const invite = await openInvite(ctx.db.query, ctx.params[0]);
    return { project: invite.project_name, color: invite.color, role: invite.role, inviter: invite.inviter ?? 'A member', locked: Boolean(invite.email) };
}, { open: true });

route('POST', 'invites/:token/accept', async (ctx) => {
    return ctx.db.tx(async (q) => {
        const invite = await openInvite(q, ctx.params[0]);
        if (invite.email && invite.email !== ctx.user.email) fail(403, 'This invitation was made for a different email address.');
        const added = await q(
            `insert into taskflow.members (project_id, user_id, role) values ($1, $2, $3)
             on conflict do nothing returning user_id`,
            [invite.project_id, ctx.user.id, invite.role],
        );
        if (added.length) {
            // Each link admits one person.
            await q('delete from taskflow.invites where id = $1', [invite.id]);
            await log(q, invite.project_id, null, ctx.user.id, `joined as ${invite.role}`);
            await touch(q, invite.project_id);
            await notify(q, [invite.created_by], ctx.user.id, `${ctx.user.name} joined ${invite.project_name}`, `Joined as ${invite.role}`, `/project/${invite.project_id}?tab=team`);
        }
        return { project: String(invite.project_id) };
    });
});

route('PATCH', 'projects/:id/members/:user', async (ctx) => {
    const row = await project(ctx, ctx.params[0], 'admin');
    const userId = Number(ctx.params[1]);
    const role = ctx.body.role as Role;
    if (!(role in RANK)) fail(400, 'Unknown role');
    await ctx.db.tx(async (q) => {
        await q('select id from taskflow.projects where id = $1 for update', [row.id]);
        const members = await q('select m.role, m.user_id, u.name from taskflow.members m join taskflow.users u on u.id = m.user_id where m.project_id = $1', [row.id]);
        const target = members.find((m) => m.user_id === userId) ?? fail(404, 'That person is not in this project.');
        if ((role === 'owner' || target.role === 'owner') && row.role !== 'owner') fail(403, 'Only an owner can change who owns a project.');
        if (target.role === 'owner' && role !== 'owner' && members.filter((m) => m.role === 'owner').length === 1) {
            fail(400, 'A project needs an owner. Make someone else the owner first.');
        }
        await q('update taskflow.members set role = $3 where project_id = $1 and user_id = $2', [row.id, userId, role]);
        await log(q, row.id, null, ctx.user.id, `made ${target.name} ${role === 'admin' || role === 'owner' ? 'an' : 'a'} ${role}`);
        await touch(q, row.id);
        await notify(q, [userId], ctx.user.id, `Your role in ${row.name} is now ${role}`, '', `/project/${row.id}`);
    });
});

/** Removing yourself is leaving; removing anyone else needs admin rights. */
route('DELETE', 'projects/:id/members/:user', async (ctx) => {
    const userId = Number(ctx.params[1]);
    const leaving = userId === ctx.user.id;
    const row = await project(ctx, ctx.params[0], leaving ? 'viewer' : 'admin');
    await ctx.db.tx(async (q) => {
        await q('select id from taskflow.projects where id = $1 for update', [row.id]);
        const members = await q('select m.role, m.user_id, u.name from taskflow.members m join taskflow.users u on u.id = m.user_id where m.project_id = $1', [row.id]);
        const target = members.find((m) => m.user_id === userId) ?? fail(404, 'That person is not in this project.');
        if (target.role === 'owner') {
            if (row.role !== 'owner') fail(403, 'Only an owner can remove an owner.');
            if (members.filter((m) => m.role === 'owner').length === 1) fail(400, 'A project needs an owner. Make someone else the owner first.');
        }
        await q('delete from taskflow.members where project_id = $1 and user_id = $2', [row.id, userId]);
        await q('update taskflow.tasks set assignee_id = null where project_id = $1 and assignee_id = $2', [row.id, userId]);
        await log(q, row.id, null, ctx.user.id, leaving ? 'left the project' : `removed ${target.name}`);
        await touch(q, row.id);
    });
});
