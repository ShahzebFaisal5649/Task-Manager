// CSV import, the status report, calendar entries, the fuller export and the sign-in limit.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readTaskCsv, tasksToCsv } from '@/lib/csv';
import { tasksToIcs } from '@/lib/ics';
import { statusReport } from '@/lib/report';
import type { Task } from '@/lib/types';
import { dispatch } from '@/server/app';
import { connectPglite, type Db, migrate, useDb } from '@/server/db';

let db: Db;
beforeAll(async () => {
    db = await migrate(await connectPglite());
    useDb(db);
});
afterAll(() => db.close());

function client(ip: string) {
    let cookie = '';
    return async (method: string, path: string, body?: unknown, from = ip) => {
        const response = await dispatch(
            new Request(`http://test/api/${path}`, {
                method,
                headers: { 'x-forwarded-for': from, ...(cookie && { cookie }), ...(method !== 'GET' && { 'content-type': 'application/json' }) },
                body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
            }),
        );
        const set = response.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0];
        return { status: response.status, ...(await response.json()) };
    };
}

const task = (over: Partial<Task>): Task => ({
    _id: '1', project: '1', number: 1, order: 0, title: 'T', description: '', status: 'todo', priority: 'medium', dueDate: null,
    tags: [], subtasks: [], assignee: null, createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z', completedAt: null, comments: 0, ...over,
});

describe('CSV', () => {
    it('reads back what the export writes, assignee included', () => {
        const csv = tasksToCsv([task({ title: '=Sum, "quoted"', assignee: '7', tags: ['a', 'b'], description: 'two\nlines' })], [{ _id: '7', name: 'Ada' }]);
        expect(readTaskCsv(csv)).toEqual([
            { title: '=Sum, "quoted"', status: 'To do', priority: 'medium', dueDate: '', assignee: 'Ada', description: 'two\nlines', tags: ['a', 'b'] },
        ]);
        expect(() => readTaskCsv('Name,Due\nx,y')).toThrow(/Title/);
    });

    it('imports all rows or none, and only for people who may edit', async () => {
        const ada = client('10.1.0.1');
        await ada('POST', 'auth/register', { name: 'Ada', email: 'ada@example.com', password: 'long enough' });
        const id = (await ada('POST', 'projects', { name: 'Import' })).data._id;
        const bad = await ada('POST', `projects/${id}/import`, { rows: [{ title: 'Fine' }, { title: 'Bad', dueDate: '31/01/2027' }] });
        expect(bad.status).toBe(400);
        expect(bad.message).toContain('Row 3');
        expect((await ada('GET', `projects/${id}`)).data.tasks).toHaveLength(0);
        const good = await ada('POST', `projects/${id}/import`, { rows: [{ title: 'One', status: 'In progress', priority: 'High', assignee: 'ada' }, { title: 'Two' }] });
        expect(good.data).toEqual({ added: 2 });
        const { tasks } = (await ada('GET', `projects/${id}`)).data;
        expect(tasks.find((t: Task) => t.title === 'One')).toMatchObject({ status: 'in-progress', priority: 'high' });
        expect(tasks.find((t: Task) => t.title === 'One').assignee).toBeTruthy();

        const eve = client('10.1.0.2');
        await eve('POST', 'auth/register', { name: 'Eve', email: 'eve@example.com', password: 'long enough' });
        expect((await eve('POST', `projects/${id}/import`, { rows: [{ title: 'x' }] })).status).toBe(404);

        const exported = (await ada('GET', 'me/export')).data;
        expect(exported.activity.length).toBeGreaterThan(0);
        expect(Array.isArray(exported.notifications)).toBe(true);
    });
});

describe('sign-in limit', () => {
    it('does not let a stranger lock the owner of an address out', async () => {
        const owner = client('10.2.0.1');
        await owner('POST', 'auth/register', { name: 'Bo', email: 'bo@example.com', password: 'long enough' });
        const stranger = client('10.2.0.99');
        for (let i = 0; i < 8; i += 1) await stranger('POST', 'auth/login', { email: 'bo@example.com', password: 'wrong guess' });
        expect((await stranger('POST', 'auth/login', { email: 'bo@example.com', password: 'wrong guess' })).status).toBe(429);
        expect((await owner('POST', 'auth/login', { email: 'bo@example.com', password: 'long enough' })).status).toBe(201);
    });
});

describe('report and calendar', () => {
    const tasks = [
        task({ _id: '1', dueDate: '2027-01-05', assignee: '7' }),
        task({ _id: '2', dueDate: '2027-01-12', title: 'a, b; c' }),
        task({ _id: '3', status: 'done', dueDate: '2027-01-09', completedAt: '2027-01-08T10:00:00Z' }),
    ];
    it('counts overdue, coming and finished work', () => {
        const report = statusReport(tasks, [{ _id: '7', name: 'Ada' }], '2027-01-10');
        expect([report.open, report.overdue.length, report.coming.length, report.finished.length]).toEqual([2, 1, 1, 1]);
        expect(report.people).toEqual([{ name: 'Ada', open: 1, overdue: 1 }, { name: 'Nobody', open: 1, overdue: 0 }]);
    });
    it('writes all-day entries for open tasks only', () => {
        const ics = tasksToIcs(tasks, new Date('2027-01-10T00:00:00Z'));
        expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
        expect(ics).toContain('DTSTART;VALUE=DATE:20270105\r\nDTEND;VALUE=DATE:20270106');
        expect(ics).toContain('SUMMARY:a\\, b\\; c');
    });
});
