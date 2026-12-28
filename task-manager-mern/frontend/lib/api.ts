import Cookies from 'js-cookie';
import type { Source } from './gemini';
import type { Project, ProjectSummary, Status, Task, TaskDraft, User } from './types';

const BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

export const token = {
    get: () => Cookies.get('token'),
    set: (value: string) =>
        Cookies.set('token', value, { expires: 30, sameSite: 'lax', secure: location.protocol === 'https:' }),
    clear: () => Cookies.remove('token'),
};

export class ApiError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

export const authHeaders = (): Record<string, string> => {
    const value = token.get();
    return value ? { Authorization: `Bearer ${value}` } : {};
};

async function request<T>(method: string, path: string, payload?: unknown): Promise<T> {
    let response: Response;
    try {
        response = await fetch(BASE + path, {
            method,
            headers: { 'Content-Type': 'application/json', ...authHeaders() },
            body: payload === undefined ? undefined : JSON.stringify(payload),
        });
    } catch {
        throw new ApiError(0, 'Network error. Please check your connection.');
    }
    const json = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, json?.message || 'Request failed');
    return json.data as T;
}

type Session = User & { token: string };
type ProjectInput = { name: string; description: string; color: string };

export const api = {
    register: (data: { name: string; email: string; password: string }) =>
        request<Session>('POST', '/auth/register', data),
    login: (data: { email: string; password: string }) => request<Session>('POST', '/auth/login', data),
    me: () => request<User>('GET', '/auth/me'),

    projects: () => request<ProjectSummary[]>('GET', '/projects'),
    project: (id: string) => request<Project>('GET', `/projects/${id}`),
    createProject: (data: ProjectInput) => request<Project>('POST', '/projects', data),
    deleteProject: (id: string) => request<unknown>('DELETE', `/projects/${id}`),

    recentTasks: () => request<Task[]>('GET', '/tasks'),
    tasks: (projectId: string) => request<Task[]>('GET', `/projects/${projectId}/tasks`),
    createTask: (projectId: string, data: Partial<TaskDraft>) =>
        request<Task>('POST', `/projects/${projectId}/tasks`, data),
    updateTask: (id: string, data: Partial<TaskDraft>) => request<Task>('PUT', `/tasks/${id}`, data),
    deleteTask: (id: string) => request<unknown>('DELETE', `/tasks/${id}`),
    moveTask: (projectId: string, taskId: string, status: Status, index: number) =>
        request<unknown>('PUT', `/projects/${projectId}/board`, { taskId, status, index }),

    parse: (projectId: string, text: string, today: string) =>
        request<{ draft: TaskDraft; source: Source }>('POST', `/projects/${projectId}/parse`, { text, today }),
    breakdown: (title: string, description: string) =>
        request<{ subtasks: string[]; source: Source }>('POST', '/ai/breakdown', { title, description }),
};
