import type { Query, Row } from './db';
import type { Ctx } from './http';
import { fail } from './security';

export const RANK = { viewer: 0, member: 1, admin: 2, owner: 3 } as const;
export type Role = keyof typeof RANK;

/**
 * The project as seen by the signed-in user. People outside it get 404, so nobody can
 * learn which projects exist; members without enough rights get 403.
 */
export async function project(ctx: Ctx, id: string | number, need: Role = 'viewer', query: Query = ctx.db.query) {
    const [row] = await query(
        `select p.*, m.role from taskflow.projects p
         join taskflow.members m on m.project_id = p.id and m.user_id = $2 where p.id = $1`,
        [Number(id), ctx.user.id],
    );
    if (!row) fail(404, 'Project not found');
    if (RANK[row.role as Role] < RANK[need]) {
        fail(403, need === 'member' ? 'Viewers can read this project but not change it.' : `Only project ${need}s can do that.`);
    }
    return row;
}

export async function task(ctx: Ctx, id: string, need: Role = 'viewer') {
    const [row] = await ctx.db.query('select * from taskflow.tasks where id = $1', [Number(id)]);
    if (!row) fail(404, 'Task not found');
    try {
        const home = await project(ctx, row.project_id, need);
        return { row, home };
    } catch (error) {
        if ((error as { status?: number }).status === 404) fail(404, 'Task not found');
        throw error;
    }
}

export const touch = (query: Query, projectId: number) =>
    query('update taskflow.projects set version = version + 1 where id = $1', [projectId]);

export const log = (query: Query, projectId: number, taskId: number | null, userId: number, text: string) =>
    query('insert into taskflow.activity (project_id, task_id, user_id, text) values ($1, $2, $3, $4)', [
        projectId,
        taskId,
        userId,
        text,
    ]);

export async function notify(query: Query, userIds: (number | null)[], except: number, title: string, body: string, link: string) {
    for (const id of new Set(userIds)) {
        if (!id || id === except) continue;
        await query('insert into taskflow.notifications (user_id, title, body, link) values ($1, $2, $3, $4)', [id, title, body, link]);
    }
}

export const publicUser = (u: Row) => ({
    _id: String(u.id),
    name: u.name as string,
    email: u.email as string,
    title: u.title as string,
    color: u.color as string,
});

/** For the signed-in person's own record only. */
export const selfUser = (u: Row) => ({ ...publicUser(u), hasRecoveryCode: Boolean(u.recovery_hash) });

export const toProject = (p: Row) => ({
    _id: String(p.id),
    name: p.name as string,
    description: p.description as string,
    color: p.color as string,
    key: p.key as string,
    archived: p.archived as boolean,
    role: p.role as Role,
    version: p.version as number,
});

export const toTask = (t: Row) => ({
    _id: String(t.id),
    project: String(t.project_id),
    number: t.number as number,
    title: t.title as string,
    description: t.description as string,
    status: t.status,
    priority: t.priority,
    dueDate: (t.due_date as string | null) ?? null,
    tags: t.tags as string[],
    subtasks: (typeof t.subtasks === 'string' ? JSON.parse(t.subtasks) : t.subtasks) as { title: string; completed: boolean }[],
    assignee: t.assignee_id ? String(t.assignee_id) : null,
    order: t.position as number,
    createdAt: t.created_at as string,
    updatedAt: t.updated_at as string,
    completedAt: (t.completed_at as string | null) ?? null,
    comments: Number(t.comments ?? 0),
});
