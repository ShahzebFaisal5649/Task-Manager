import { toTask } from '../access';
import { route } from '../http';
import { fail, rateLimit } from '../security';
import { addExample } from '../example';

route('GET', 'notifications', async (ctx) => {
    const rows = await ctx.db.query('select * from taskflow.notifications where user_id = $1 order by id desc limit 100', [ctx.user.id]);
    return rows.map((n) => ({ _id: String(n.id), title: n.title, body: n.body, link: n.link, read: Boolean(n.read_at), at: n.created_at }));
});

route('POST', 'notifications/read', async (ctx) => {
    const id = ctx.body.id === undefined ? null : Number(ctx.body.id) || 0;
    await ctx.db.query(
        'update taskflow.notifications set read_at = now() where user_id = $1 and read_at is null and ($2::int is null or id = $2::int)',
        [ctx.user.id, id],
    );
});

route('POST', 'example', async (ctx) => {
    await rateLimit(ctx.db.query, `example:${ctx.user.id}`, 5, 3600);
    const [{ n }] = await ctx.db.query('select count(*) as n from taskflow.members where user_id = $1', [ctx.user.id]);
    if (Number(n)) fail(400, 'Example data can only be added to an empty workspace.');
    const today = typeof ctx.body.today === 'string' ? ctx.body.today : '';
    await ctx.db.tx((q) => addExample(q, ctx.user.id, today));
});

/** The signed-in person's account, their projects and tasks, own comments, notifications and project activity. */
route('GET', 'me/export', async (ctx) => {
    const mine = 'select project_id from taskflow.members where user_id = $1';
    const [projects, tasks, comments, notifications, activity] = await Promise.all([
        ctx.db.query(`select id, name, description, key, color, archived, created_at from taskflow.projects where id in (${mine}) order by id`, [ctx.user.id]),
        ctx.db.query(`select * from taskflow.tasks where project_id in (${mine}) order by id`, [ctx.user.id]),
        ctx.db.query('select task_id, body, created_at from taskflow.comments where user_id = $1 order by id', [ctx.user.id]),
        ctx.db.query('select title, body, link, read_at, created_at from taskflow.notifications where user_id = $1 order by id', [ctx.user.id]),
        ctx.db.query(
            `select a.project_id, a.task_id, u.name as who, a.text, a.created_at from taskflow.activity a
             left join taskflow.users u on u.id = a.user_id where a.project_id in (${mine}) order by a.id`,
            [ctx.user.id],
        ),
    ]);
    return {
        account: { name: ctx.user.name, email: ctx.user.email, title: ctx.user.title, createdAt: ctx.user.created_at },
        projects,
        tasks: tasks.map(toTask),
        comments,
        notifications,
        activity,
    };
});
