// The demo: the whole API answered from localStorage with invented data, so the app
// can be tried without a database or an account. Nothing here leaves the browser.
import type { Api, ProjectInput } from './api';
import { moveTask } from './board';
import { localToday } from './dates';
import { ApiError } from './errors';
import { parseTask, splitSteps } from './parseTask';
import type { Priority, Project, Status, Task, TaskDraft, User } from './types';
import { InputError, projectFields, taskFields } from './validate';

export const DEMO_KEY = 'taskflow:demo-data';
const FLAG = 'taskflow:demo';

export const DEMO_USER: User = { _id: 'demo', name: 'Demo visitor', email: 'demo@example.com' };

export const isDemo = () => typeof window !== 'undefined' && window.localStorage?.getItem(FLAG) === '1';

interface Data {
    projects: Project[];
    tasks: Task[];
}

const newId = () => Math.random().toString(36).slice(2, 12);

const dayFromToday = (offset: number) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return localToday(date);
};

type Seed = [string, Status, Priority, number | null, string[], string?];

export function seedData(): Data {
    const projects: Project[] = [
        { _id: 'studio', name: 'Studio website', description: 'New site for a photography studio', color: '#2341a8' },
        { _id: 'event', name: 'Autumn open day', description: 'Venue, invitations and catering', color: '#1f6f6b' },
        { _id: 'flat', name: 'Flat move', description: 'Everything before the keys are handed back', color: '#a8741a' },
    ];
    const seeds: Record<string, Seed[]> = {
        studio: [
            ['Write copy for the services page', 'todo', 'medium', 3, ['copy']],
            ['Choose twelve portfolio photos', 'todo', 'high', 1, ['design']],
            ['Set up the contact form', 'todo', 'low', 12, ['build']],
            ['Draft the page layouts', 'in-progress', 'high', -1, ['design'], 'Home, portfolio, contact'],
            ['Compress the gallery images', 'in-progress', 'medium', 5, ['build']],
            ['Register the domain name', 'done', 'medium', -6, []],
            ['Agree the sitemap', 'done', 'low', -9, []],
        ],
        event: [
            ['Confirm the caterer', 'todo', 'high', 2, ['food']],
            ['Print name badges', 'todo', 'low', 16, []],
            ['Send invitations', 'in-progress', 'high', 0, ['guests']],
            ['Plan the room layout', 'in-progress', 'medium', 9, ['venue']],
            ['Book the hall', 'done', 'high', -12, ['venue']],
        ],
        flat: [
            ['Cancel the broadband', 'todo', 'medium', 6, []],
            ['Book a van', 'todo', 'high', -2, ['transport']],
            ['Pack the books', 'in-progress', 'low', null, []],
            ['Photograph the meter readings', 'todo', 'medium', 14, []],
            ['Give notice to the landlord', 'done', 'high', -20, []],
        ],
    };
    const order: Record<string, number> = {};
    let age = 0;
    const tasks = Object.entries(seeds).flatMap(([project, list]) =>
        list.map(([title, status, priority, due, tags, steps]): Task => {
            const slot = `${project}:${status}`;
            order[slot] = (order[slot] ?? -1) + 1;
            age += 1;
            return {
                _id: newId(),
                project,
                title,
                description: '',
                status,
                priority,
                dueDate: due === null ? null : dayFromToday(due),
                tags,
                subtasks: steps ? steps.split(', ').map((s, i) => ({ title: s, completed: i === 0 })) : [],
                order: order[slot],
                createdAt: new Date(Date.now() - age * 3_600_000).toISOString(),
            };
        }),
    );
    return { projects, tasks };
}

function read(): Data {
    try {
        const saved = JSON.parse(window.localStorage.getItem(DEMO_KEY) ?? 'null') as Data | null;
        if (saved && Array.isArray(saved.projects) && Array.isArray(saved.tasks)) return saved;
    } catch {
        // Unreadable data is replaced with a fresh sample.
    }
    const fresh = seedData();
    write(fresh);
    return fresh;
}

const write = (data: Data) => window.localStorage.setItem(DEMO_KEY, JSON.stringify(data));

export function startDemo() {
    window.localStorage.setItem(FLAG, '1');
    read();
}

export function stopDemo() {
    window.localStorage.removeItem(FLAG);
}

export function resetDemo() {
    write(seedData());
}

const find = <T extends { _id: string }>(list: T[], id: string, what: string): T => {
    const found = list.find((item) => item._id === id);
    if (!found) throw new ApiError(404, `${what} not found`);
    return found;
};

/** Runs a change and saves it, reporting bad input the way the server does. */
async function change<T>(fn: (data: Data) => T): Promise<T> {
    const data = read();
    try {
        const result = fn(data);
        write(data);
        return result;
    } catch (error) {
        if (error instanceof InputError) throw new ApiError(400, error.message);
        throw error;
    }
}

const nextOrder = (tasks: Task[], project: string, status: Status) =>
    tasks.filter((t) => t.project === project && t.status === status).reduce((max, t) => Math.max(max, t.order + 1), 0);

const newestFirst = (a: Task, b: Task) => b.createdAt.localeCompare(a.createdAt);

export const demoApi: Api = {
    register: async () => {
        throw new ApiError(400, 'Leave the demo to create an account');
    },
    login: async () => {
        throw new ApiError(400, 'Leave the demo to sign in');
    },
    me: async () => DEMO_USER,

    projects: async () => {
        const { projects, tasks } = read();
        return projects.map((p) => {
            const counts = { todo: 0, 'in-progress': 0, done: 0 };
            tasks.filter((t) => t.project === p._id).forEach((t) => (counts[t.status] += 1));
            return { ...p, counts };
        });
    },
    project: async (id) => find(read().projects, id, 'Project'),
    createProject: (input: ProjectInput) =>
        change((data) => {
            const project = { _id: newId(), description: '', color: '#2341a8', name: '', ...projectFields({ ...input }) };
            data.projects.unshift(project);
            return project;
        }),
    updateProject: (id, input) =>
        change((data) => Object.assign(find(data.projects, id, 'Project'), projectFields({ ...input }, true))),
    deleteProject: (id) =>
        change((data) => {
            find(data.projects, id, 'Project');
            data.projects = data.projects.filter((p) => p._id !== id);
            data.tasks = data.tasks.filter((t) => t.project !== id);
            return {};
        }),

    allTasks: async () => read().tasks.sort(newestFirst),
    tasks: async (projectId) => read().tasks.filter((t) => t.project === projectId).sort((a, b) => a.order - b.order),
    createTask: (projectId, input: Partial<TaskDraft>) =>
        change((data) => {
            find(data.projects, projectId, 'Project');
            const fields = taskFields({ ...input }) as TaskDraft;
            const task: Task = {
                ...fields,
                _id: newId(),
                project: projectId,
                order: nextOrder(data.tasks, projectId, fields.status),
                createdAt: new Date().toISOString(),
            };
            data.tasks.push(task);
            return task;
        }),
    updateTask: (id, input) =>
        change((data) => {
            const task = find(data.tasks, id, 'Task');
            const fields = taskFields({ ...input }, true);
            if (fields.status && fields.status !== task.status) {
                task.order = nextOrder(data.tasks, task.project, fields.status);
            }
            return Object.assign(task, fields);
        }),
    deleteTask: (id) =>
        change((data) => {
            find(data.tasks, id, 'Task');
            data.tasks = data.tasks.filter((t) => t._id !== id);
            return {};
        }),
    moveTask: (projectId, taskId, status, index) =>
        change((data) => {
            const mine = data.tasks.filter((t) => t.project === projectId);
            find(mine, taskId, 'Task');
            const moved = new Map(moveTask(mine, taskId, status, index).map((t) => [t._id, t]));
            data.tasks = data.tasks.map((t) => moved.get(t._id) ?? t);
            return {};
        }),

    parse: async (_projectId, text, today) => ({ draft: parseTask(text.slice(0, 500), today), source: 'local' }),
    breakdown: async (title, description) => ({ subtasks: splitSteps(title, description), source: 'local' }),
};
