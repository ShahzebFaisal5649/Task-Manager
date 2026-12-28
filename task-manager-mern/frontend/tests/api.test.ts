// Calls the real route handlers against a real (in-memory) MongoDB.
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as register } from '@/app/api/auth/register/route';
import { PUT as move } from '@/app/api/projects/[id]/board/route';
import { DELETE as deleteProject, PUT as updateProject } from '@/app/api/projects/[id]/route';
import { GET as listTasks, POST as createTask } from '@/app/api/projects/[id]/tasks/route';
import { GET as listProjects, POST as createProject } from '@/app/api/projects/route';
import { PUT as updateTask } from '@/app/api/tasks/[id]/route';

let mongo: MongoMemoryServer;

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('test');
    process.env.JWT_SECRET = 'test-only-secret';
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

type Handler = (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>;

async function call(handler: unknown, method: string, body?: unknown, token?: string, id = '') {
    const request = new NextRequest('http://test/api', {
        method,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const response = await (handler as Handler)(request, { params: Promise.resolve({ id }) });
    return { status: response.status, ...(await response.json()) };
}

const signUp = async (email: string) =>
    (await call(register, 'POST', { name: 'Test', email, password: 'secret123' })).data.token as string;

describe('API', () => {
    it('registers once per email, whatever the capitals, and logs in', async () => {
        await signUp('Ada@Example.tech');
        const again = await call(register, 'POST', { name: 'A', email: 'ada@example.tech', password: 'secret123' });
        expect(again.status).toBe(409);
        expect((await call(login, 'POST', { email: 'ADA@example.tech', password: 'secret123' })).status).toBe(200);
        expect((await call(login, 'POST', { email: 'ada@example.tech', password: 'wrong' })).status).toBe(401);
    });

    it('creates, completes and reorders tasks', async () => {
        const token = await signUp('bo@example.com');
        const project = (await call(createProject, 'POST', { name: 'Launch' }, token)).data;
        const add = async (title: string) =>
            (await call(createTask, 'POST', { title, tags: ['x'], subtasks: [{ title: 'step' }] }, token, project._id)).data;
        const first = await add('first');
        const second = await add('second');
        expect(first).toMatchObject({ tags: ['x'], subtasks: [{ title: 'step', completed: false }] });

        const done = await call(updateTask, 'PUT', { status: 'done', dueDate: '2026-03-02' }, token, first._id);
        expect(done.data).toMatchObject({ status: 'done', dueDate: '2026-03-02', title: 'first' });

        await call(move, 'PUT', { taskId: second._id, status: 'done', index: 0 }, token, project._id);
        const tasks = (await call(listTasks, 'GET', undefined, token, project._id)).data;
        expect(tasks.map((t: { title: string }) => t.title)).toEqual(['second', 'first']);

        const [summary] = (await call(listProjects, 'GET', undefined, token)).data;
        expect(summary.counts).toEqual({ todo: 0, 'in-progress': 0, done: 2 });
    });

    it('keeps users apart and ignores fields a client may not set', async () => {
        const owner = await signUp('cy@example.com');
        const other = await signUp('di@example.com');
        const project = (await call(createProject, 'POST', { name: 'Private' }, owner)).data;
        const task = (await call(createTask, 'POST', { title: 'mine' }, owner, project._id)).data;

        expect((await call(listTasks, 'GET', undefined, other, project._id)).status).toBe(404);
        expect((await call(updateTask, 'PUT', { title: 'stolen' }, other, task._id)).status).toBe(404);
        expect((await call(deleteProject, 'DELETE', undefined, other, project._id)).status).toBe(404);
        expect((await call(listTasks, 'GET', undefined, undefined, project._id)).status).toBe(401);
        expect((await call(listTasks, 'GET', undefined, owner, 'not-an-id')).status).toBe(404);

        const updated = await call(updateProject, 'PUT', { name: 'Renamed', owner: task._id }, owner, project._id);
        expect(updated.data).toMatchObject({ name: 'Renamed', owner: project.owner });
        expect((await call(updateTask, 'PUT', { status: 'completed' }, owner, task._id)).status).toBe(400);
    });
});
