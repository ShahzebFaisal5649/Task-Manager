import { moveTask } from '@/lib/board';
import { breakdown, draftTask } from '@/lib/gemini';
import { type Status, STATUS_LABEL, STATUSES, type TaskDraft } from '@/lib/types';
import { InputError, isDate, isStatus, taskFields, text } from '@/lib/validate';
import { log, notify, project, task, touch, toTask } from '../access';
import type { Query, Row } from '../db';
import { type Ctx, route } from '../http';
import { fail, rateLimit } from '../security';
import { TASK_COLUMNS } from './projects';

const MAX_TASKS = 1000;

/** undefined: leave as is. null: nobody. Otherwise a person who belongs to the project. */
async function assignee(query: Query, projectId: number, value: unknown) {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;
    const [member] = await query('select user_id from taskflow.members where project_id = $1 and user_id = $2', [projectId, Number(value) || 0]);
    if (!member) throw new InputError('The person assigned must be in this project.');
    return member.user_id as number;
}

const nextPosition = async (query: Query, projectId: number, status: string) =>
    (await query('select coalesce(max(position) + 1, 0) as next from taskflow.tasks where project_id = $1 and status = $2', [projectId, status]))[0]
        .next as number;

const reference = (home: Row, row: Row) => `${home.key}-${row.number}`;
const link = (row: Row) => `/project/${row.project_id}?task=${row.id}`;

export async function insertTask(query: Query, projectId: number, userId: number, draft: TaskDraft, who: number | null = null) {
    // Locking the project row hands out numbers and positions one at a time.
    const [home] = await query('update taskflow.projects set next_number = next_number + 1, version = version + 1 where id = $1 returning *', [projectId]);
    const [row] = await query(
        `insert into taskflow.tasks (project_id, number, title, description, status, priority, due_date, tags, subtasks, assignee_id, position, created_by, completed_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, case when $5 = 'done' then now() end) returning *`,
        [
            projectId, home.next_number, draft.title, draft.description, draft.status, draft.priority, draft.dueDate,
            draft.tags, JSON.stringify(draft.subtasks), who, await nextPosition(query, projectId, draft.status), userId,
        ],
    );
    return { home, row };
}

route('POST', 'projects/:id/tasks', async (ctx) => {
    const home = await project(ctx, ctx.params[0], 'member');
    await rateLimit(ctx.db.query, `task:${ctx.user.id}`, 600, 3600);
    const draft = taskFields(ctx.body) as TaskDraft;
    return ctx.db.tx(async (q) => {
        const [{ n }] = await q('select count(*) as n from taskflow.tasks where project_id = $1', [home.id]);
        if (Number(n) >= MAX_TASKS) fail(400, `A project can hold ${MAX_TASKS} tasks. Delete finished ones to make room.`);
        const who = (await assignee(q, home.id, ctx.body.assignee)) ?? null;
        const { row } = await insertTask(q, home.id, ctx.user.id, draft, who);
        await log(q, home.id, row.id, ctx.user.id, `added ${reference(home, row)} “${row.title}”`);
        await notify(q, [who], ctx.user.id, `${ctx.user.name} assigned you ${reference(home, row)}`, row.title, link(row));
        return toTask(row);
    });
});

const IMPORT_LIMIT = 200;

/** Adds the rows of a spreadsheet. All of them are checked first: a bad row means nothing is added. */
route('POST', 'projects/:id/import', async (ctx) => {
    const home = await project(ctx, ctx.params[0], 'member');
    await rateLimit(ctx.db.query, `import:${ctx.user.id}`, 20, 3600);
    const rows = ctx.body.rows;
    if (!Array.isArray(rows) || !rows.length) throw new InputError('The file has no tasks in it.');
    if (rows.length > IMPORT_LIMIT) throw new InputError(`Import at most ${IMPORT_LIMIT} tasks at a time.`);
    return ctx.db.tx(async (q) => {
        const [{ n }] = await q('select count(*) as n from taskflow.tasks where project_id = $1', [home.id]);
        if (Number(n) + rows.length > MAX_TASKS) fail(400, `A project can hold ${MAX_TASKS} tasks. There is room for ${MAX_TASKS - Number(n)} more.`);
        const people = await q(
            'select u.id, u.name, u.email from taskflow.members m join taskflow.users u on u.id = m.user_id where m.project_id = $1',
            [home.id],
        );
        const told = new Map<number, number>();
        for (const [index, raw] of (rows as Record<string, unknown>[]).entries()) {
            let draft: TaskDraft;
            let who: number | null = null;
            try {
                const said = String(raw?.status ?? '').toLowerCase();
                const status = STATUSES.find((s) => s === said || STATUS_LABEL[s].toLowerCase() === said) ?? (said || undefined);
                draft = taskFields({ ...raw, status, priority: String(raw?.priority ?? '').toLowerCase() || undefined }) as TaskDraft;
                const named = String(raw?.assignee ?? '').trim().toLowerCase();
                if (named) {
                    const found = people.filter((p) => p.email === named || String(p.name).toLowerCase() === named);
                    if (found.length !== 1) throw new InputError(`“${raw.assignee}” does not match one person in this project.`);
                    who = found[0].id as number;
                }
            } catch (error) {
                if (error instanceof InputError) throw new InputError(`Row ${index + 2}: ${error.message}`);
                throw error;
            }
            await insertTask(q, home.id, ctx.user.id, draft, who);
            if (who) told.set(who, (told.get(who) ?? 0) + 1);
        }
        await log(q, home.id, null, ctx.user.id, `imported ${rows.length} ${rows.length === 1 ? 'task' : 'tasks'}`);
        for (const [who, count] of told) {
            await notify(q, [who], ctx.user.id, `${ctx.user.name} assigned you ${count} imported ${count === 1 ? 'task' : 'tasks'}`, home.name, `/project/${home.id}`);
        }
        return { added: rows.length };
    });
});

route('GET', 'tasks/:id', async (ctx) => {
    const { row, home } = await task(ctx, ctx.params[0]);
    const [comments, history] = await Promise.all([
        ctx.db.query(
            `select c.*, u.name, u.color from taskflow.comments c left join taskflow.users u on u.id = c.user_id
             where c.task_id = $1 order by c.id`,
            [row.id],
        ),
        ctx.db.query(
            `select a.*, u.name from taskflow.activity a left join taskflow.users u on u.id = a.user_id
             where a.task_id = $1 order by a.id desc limit 30`,
            [row.id],
        ),
    ]);
    return {
        task: toTask({ ...row, comments: comments.length }),
        role: home.role,
        comments: comments.map((c) => ({
            _id: String(c.id),
            body: c.body,
            who: c.name ?? 'A former member',
            color: c.color ?? '#44536b',
            mine: c.user_id === ctx.user.id,
            at: c.created_at,
        })),
        history: history.map((a) => ({ _id: String(a.id), who: a.name ?? 'A former member', text: a.text, at: a.created_at })),
    };
});

route('PATCH', 'tasks/:id', async (ctx) => {
    const { row, home } = await task(ctx, ctx.params[0], 'member');
    const fields = taskFields(ctx.body, true);
    return ctx.db.tx(async (q) => {
        await q('select id from taskflow.projects where id = $1 for update', [home.id]);
        const who = await assignee(q, home.id, ctx.body.assignee);
        const moved = fields.status !== undefined && fields.status !== row.status;
        const next = {
            title: fields.title ?? row.title,
            description: fields.description ?? row.description,
            status: fields.status ?? row.status,
            priority: fields.priority ?? row.priority,
            due: fields.dueDate === undefined ? row.due_date : fields.dueDate,
            tags: fields.tags ?? row.tags,
            subtasks: fields.subtasks ?? toTask(row).subtasks,
            assignee: who === undefined ? row.assignee_id : who,
            position: moved ? await nextPosition(q, home.id, fields.status!) : row.position,
        };
        const [saved] = await q(
            `update taskflow.tasks set title = $2, description = $3, status = $4, priority = $5, due_date = $6, tags = $7,
                subtasks = $8::jsonb, assignee_id = $9, position = $10, updated_at = now(),
                completed_at = case when $4 = 'done' then coalesce(completed_at, now()) end
             where id = $1 returning *`,
            [row.id, next.title, next.description, next.status, next.priority, next.due, next.tags, JSON.stringify(next.subtasks), next.assignee, next.position],
        );
        const ref = reference(home, row);
        if (moved) await log(q, home.id, row.id, ctx.user.id, `moved ${ref} to ${STATUS_LABEL[next.status as Status]}`);
        else await log(q, home.id, row.id, ctx.user.id, `updated ${ref}`);
        if (who && who !== row.assignee_id) await notify(q, [who], ctx.user.id, `${ctx.user.name} assigned you ${ref}`, saved.title, link(saved));
        if (moved && next.status === 'done') await notify(q, [row.created_by], ctx.user.id, `${ctx.user.name} finished ${ref}`, saved.title, link(saved));
        await touch(q, home.id);
        return toTask(saved);
    });
});

route('DELETE', 'tasks/:id', async (ctx) => {
    const { row, home } = await task(ctx, ctx.params[0], 'member');
    await ctx.db.tx(async (q) => {
        await q('delete from taskflow.tasks where id = $1', [row.id]);
        await log(q, home.id, null, ctx.user.id, `deleted ${reference(home, row)} “${row.title}”`);
        await touch(q, home.id);
    });
});

/** Persists a drag and drop: put `taskId` at position `index` of the `status` column. */
route('PUT', 'projects/:id/board', async (ctx) => {
    const home = await project(ctx, ctx.params[0], 'member');
    const { taskId, status, index } = ctx.body;
    if (typeof taskId !== 'string' || !isStatus(status) || !Number.isInteger(index)) {
        throw new InputError('taskId, status and index are required');
    }
    return ctx.db.tx(async (q) => {
        await q('select id from taskflow.projects where id = $1 for update', [home.id]);
        const rows = await q(`select ${TASK_COLUMNS} from taskflow.tasks t where t.project_id = $1`, [home.id]);
        const before = rows.map((r) => ({ _id: String(r.id), status: r.status as Status, order: r.position as number }));
        const from = before.find((t) => t._id === taskId) ?? fail(404, 'Task not found');
        const changed = moveTask(before, taskId, status, index as number).filter(
            (t, i) => t.status !== before[i].status || t.order !== before[i].order,
        );
        for (const t of changed) {
            await q(
                `update taskflow.tasks set status = $2, position = $3,
                    completed_at = case when $2 = 'done' then coalesce(completed_at, now()) end where id = $1`,
                [Number(t._id), t.status, t.order],
            );
        }
        if (from.status !== status) {
            const row = rows.find((r) => String(r.id) === taskId)!;
            await log(q, home.id, row.id, ctx.user.id, `moved ${reference(home, row)} to ${STATUS_LABEL[status]}`);
            if (status === 'done') {
                await notify(q, [row.created_by, row.assignee_id], ctx.user.id, `${ctx.user.name} finished ${reference(home, row)}`, row.title, link(row));
            }
        }
        if (changed.length) await touch(q, home.id);
        return { changed: changed.length };
    });
});

route('POST', 'tasks/:id/comments', async (ctx) => {
    // Viewers may comment: it is how they give feedback without changing the work.
    const { row, home } = await task(ctx, ctx.params[0]);
    await rateLimit(ctx.db.query, `comment:${ctx.user.id}`, 200, 3600);
    const body = text(ctx.body.body, 'Comment', 2000, true);
    await ctx.db.tx(async (q) => {
        const earlier = await q('select distinct user_id from taskflow.comments where task_id = $1', [row.id]);
        await q('insert into taskflow.comments (task_id, user_id, body) values ($1, $2, $3)', [row.id, ctx.user.id, body]);
        const members = new Set((await q('select user_id from taskflow.members where project_id = $1', [home.id])).map((m) => m.user_id));
        const involved = [row.assignee_id, row.created_by, ...earlier.map((e) => e.user_id)].filter((id) => members.has(id));
        await notify(q, involved, ctx.user.id, `${ctx.user.name} commented on ${reference(home, row)}`, body.slice(0, 140), link(row));
        await touch(q, home.id);
    });
});

route('DELETE', 'comments/:id', async (ctx) => {
    const [comment] = await ctx.db.query('select * from taskflow.comments where id = $1', [Number(ctx.params[0])]);
    if (!comment) fail(404, 'Comment not found');
    const { home } = await task(ctx, String(comment.task_id));
    if (comment.user_id !== ctx.user.id && home.role !== 'owner' && home.role !== 'admin') {
        fail(403, 'You can only delete your own comments.');
    }
    await ctx.db.query('delete from taskflow.comments where id = $1', [comment.id]);
    await touch(ctx.db.query, home.id);
});

/* ---------- Reading sentences ---------- */

// Gemini costs the owner quota, so a configured key is rationed per person. The built-in parser is free.
async function ration(ctx: Ctx) {
    if (process.env.GEMINI_API_KEY) await rateLimit(ctx.db.query, `ai:${ctx.user.id}`, 60, 3600);
}

route('POST', 'projects/:id/parse', async (ctx) => {
    await project(ctx, ctx.params[0], 'member');
    const sentence = text(ctx.body.text, 'Text', 500, true);
    const today = isDate(ctx.body.today) ? ctx.body.today : new Date().toISOString().slice(0, 10);
    await ration(ctx);
    return draftTask(sentence, today);
});

route('POST', 'ai/breakdown', async (ctx) => {
    const title = text(ctx.body.title, 'Title', 200, true);
    const description = text(ctx.body.description, 'Description', 1000);
    await ration(ctx);
    return breakdown(title, description);
});
