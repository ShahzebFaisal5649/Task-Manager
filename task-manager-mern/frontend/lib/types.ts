export const STATUSES = ['todo', 'in-progress', 'review', 'done'] as const;
export const PRIORITIES = ['low', 'medium', 'high'] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export const STATUS_LABEL: Record<Status, string> = {
    todo: 'To do',
    'in-progress': 'In progress',
    review: 'In review',
    done: 'Done',
};

export interface Subtask {
    title: string;
    completed: boolean;
}

export interface TaskDraft {
    title: string;
    description: string;
    status: Status;
    priority: Priority;
    /** Calendar date, YYYY-MM-DD */
    dueDate: string | null;
    tags: string[];
    subtasks: Subtask[];
}

export interface Task extends TaskDraft {
    _id: string;
    project: string;
    number: number;
    order: number;
    assignee: string | null;
    createdAt: string;
    updatedAt: string;
    completedAt: string | null;
    comments: number;
}

export type Role = 'viewer' | 'member' | 'admin' | 'owner';

export interface User {
    _id: string;
    name: string;
    email: string;
    title: string;
    color: string;
    /** Present on your own record only. */
    hasRecoveryCode?: boolean;
}

export interface Member extends User {
    role: Role;
}

export interface Project {
    _id: string;
    name: string;
    description: string;
    color: string;
    key: string;
    archived: boolean;
    role: Role;
    version: number;
}

export interface ProjectWithTeam extends Project {
    members: Member[];
}

export interface Activity {
    _id: string;
    project: string;
    task: string | null;
    who: string;
    color: string;
    text: string;
    at: string;
}

export interface Overview {
    projects: ProjectWithTeam[];
    tasks: Task[];
    activity: Activity[];
    unread: number;
}

export interface Invite {
    _id: string;
    email: string;
    role: Role;
    expiresAt: string;
}

export interface ProjectDetail {
    project: Project;
    tasks: Task[];
    members: Member[];
    activity: Activity[];
    invites: Invite[];
}

export interface Comment {
    _id: string;
    body: string;
    who: string;
    color: string;
    mine: boolean;
    at: string;
}

export interface TaskDetail {
    task: Task;
    role: Role;
    comments: Comment[];
    history: { _id: string; who: string; text: string; at: string }[];
}

export interface Notice {
    _id: string;
    title: string;
    body: string;
    link: string;
    read: boolean;
    at: string;
}
