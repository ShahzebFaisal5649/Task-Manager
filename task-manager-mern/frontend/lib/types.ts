export const STATUSES = ['todo', 'in-progress', 'done'] as const;
export const PRIORITIES = ['low', 'medium', 'high'] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export const STATUS_LABEL: Record<Status, string> = {
    todo: 'To do',
    'in-progress': 'In progress',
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
    order: number;
    createdAt: string;
}

export interface Project {
    _id: string;
    name: string;
    description: string;
    color: string;
}

export interface ProjectSummary extends Project {
    counts: Record<Status, number>;
}

export interface User {
    _id: string;
    name: string;
    email: string;
}
