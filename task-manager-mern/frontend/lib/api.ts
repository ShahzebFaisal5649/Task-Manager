import type { Source } from './gemini';
import type { Notice, Overview, Project, ProjectDetail, Status, Task, TaskDetail, TaskDraft, User } from './types';

export class ApiError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

async function request<T>(method: string, path: string, payload?: unknown): Promise<T> {
    let response: Response;
    try {
        response = await fetch(`/api/${path}`, {
            method,
            // The server only accepts writes declared as JSON, which other websites cannot send.
            headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
            body: method === 'GET' ? undefined : JSON.stringify(payload ?? {}),
        });
    } catch {
        throw new ApiError(0, 'Network error. Please check your connection.');
    }
    const json = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, json?.message || 'Request failed');
    return json.data as T;
}

export type ProjectInput = { name: string; description: string; color: string };
export type TaskInput = Partial<TaskDraft> & { assignee?: string | null };

export const api = {
    register: (data: { name: string; email: string; password: string }) => request<User>('POST', 'auth/register', data),
    login: (data: { email: string; password: string }) => request<User>('POST', 'auth/login', data),
    logout: () => request<null>('POST', 'auth/logout'),
    recover: (data: { email: string; code: string; password: string }) => request<User>('POST', 'auth/recover', data),
    recoveryCode: (password: string) => request<{ code: string }>('POST', 'me/recovery-code', { password }),
    me: () => request<User | null>('GET', 'me'),
    updateMe: (data: { name: string; title: string; color: string }) => request<User>('PATCH', 'me', data),
    changePassword: (data: { current: string; next: string }) => request<null>('POST', 'me/password', data),
    signOutOthers: () => request<{ ended: number }>('POST', 'me/signout-others'),
    deleteAccount: (password: string) => request<null>('DELETE', 'me', { password }),
    exportData: () => request<unknown>('GET', 'me/export'),

    overview: () => request<Overview>('GET', 'overview'),
    addExample: (today: string) => request<null>('POST', 'example', { today }),

    project: (id: string) => request<ProjectDetail>('GET', `projects/${id}`),
    version: (id: string) => request<{ version: number }>('GET', `projects/${id}/version`),
    createProject: (data: ProjectInput) => request<Project>('POST', 'projects', data),
    updateProject: (id: string, data: Partial<ProjectInput> & { archived?: boolean }) => request<Project>('PATCH', `projects/${id}`, data),
    deleteProject: (id: string) => request<null>('DELETE', `projects/${id}`),

    importTasks: (projectId: string, rows: unknown[]) => request<{ added: number }>('POST', `projects/${projectId}/import`, { rows }),
    createTask: (projectId: string, data: TaskInput) => request<Task>('POST', `projects/${projectId}/tasks`, data),
    task: (id: string) => request<TaskDetail>('GET', `tasks/${id}`),
    updateTask: (id: string, data: TaskInput) => request<Task>('PATCH', `tasks/${id}`, data),
    deleteTask: (id: string) => request<null>('DELETE', `tasks/${id}`),
    moveTask: (projectId: string, taskId: string, status: Status, index: number) =>
        request<unknown>('PUT', `projects/${projectId}/board`, { taskId, status, index }),
    comment: (taskId: string, body: string) => request<null>('POST', `tasks/${taskId}/comments`, { body }),
    deleteComment: (id: string) => request<null>('DELETE', `comments/${id}`),

    parse: (projectId: string, text: string, today: string) =>
        request<{ draft: TaskDraft; source: Source }>('POST', `projects/${projectId}/parse`, { text, today }),
    breakdown: (title: string, description: string) =>
        request<{ subtasks: string[]; source: Source }>('POST', 'ai/breakdown', { title, description }),

    invite: (projectId: string, data: { email: string; role: string }) =>
        request<{ token: string }>('POST', `projects/${projectId}/invites`, data),
    revokeInvite: (projectId: string, id: string) => request<null>('DELETE', `projects/${projectId}/invites/${id}`),
    lookInvite: (token: string) =>
        request<{ project: string; color: string; role: string; inviter: string; locked: boolean }>('GET', `invites/${token}`),
    acceptInvite: (token: string) => request<{ project: string }>('POST', `invites/${token}/accept`),
    setRole: (projectId: string, userId: string, role: string) => request<null>('PATCH', `projects/${projectId}/members/${userId}`, { role }),
    removeMember: (projectId: string, userId: string) => request<null>('DELETE', `projects/${projectId}/members/${userId}`),

    notifications: () => request<Notice[]>('GET', 'notifications'),
    markRead: (id?: string) => request<null>('POST', 'notifications/read', id ? { id } : {}),
};
