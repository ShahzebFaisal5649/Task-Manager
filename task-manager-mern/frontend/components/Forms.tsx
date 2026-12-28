'use client';

import { type FormEvent, useState } from 'react';
import { api, type ProjectInput } from '@/lib/api';
import { PROJECT_COLORS } from '@/lib/colors';
import { PRIORITIES, type ProjectWithTeam, STATUS_LABEL, STATUSES, type TaskDraft } from '@/lib/types';
import { Modal, oops } from './ui';

export const EMPTY_DRAFT: TaskDraft = { title: '', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [], subtasks: [] };

export function ProjectFields({ initial, action, onSave }: { initial?: ProjectInput; action: string; onSave: (input: ProjectInput) => Promise<void> }) {
    const [color, setColor] = useState(initial?.color ?? PROJECT_COLORS[0][0]);
    const [saving, setSaving] = useState(false);

    const submit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setSaving(true);
        try {
            await onSave({ name: String(form.get('name')), description: String(form.get('description')), color });
        } catch (error) {
            oops(error);
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="form">
            <label>Name<input name="name" required maxLength={100} defaultValue={initial?.name} autoFocus={!initial} /></label>
            <label>Description<textarea name="description" rows={3} maxLength={500} defaultValue={initial?.description} /></label>
            <fieldset>
                <legend>Colour</legend>
                <div className="swatches">
                    {PROJECT_COLORS.map(([value, name]) => (
                        <button key={value} type="button" aria-label={name} aria-pressed={color === value} onClick={() => setColor(value)} style={{ background: value }} />
                    ))}
                </div>
            </fieldset>
            <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : action}</button>
        </form>
    );
}

/** Title, status, priority, date, person, tags: shared by the new task dialog and the task panel. */
export function TaskFields({
    draft,
    assignee,
    project,
    onDraft,
    onAssignee,
}: {
    draft: TaskDraft;
    assignee: string;
    project: ProjectWithTeam;
    onDraft: (patch: Partial<TaskDraft>) => void;
    onAssignee: (id: string) => void;
}) {
    return (
        <>
            <label>Title<input required maxLength={200} value={draft.title} onChange={(e) => onDraft({ title: e.target.value })} /></label>
            <label>Description<textarea rows={3} maxLength={1000} value={draft.description} onChange={(e) => onDraft({ description: e.target.value })} /></label>
            <div className="form-grid">
                <label>Status
                    <select value={draft.status} onChange={(e) => onDraft({ status: e.target.value as TaskDraft['status'] })}>
                        {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                    </select>
                </label>
                <label>Priority
                    <select value={draft.priority} onChange={(e) => onDraft({ priority: e.target.value as TaskDraft['priority'] })}>
                        {PRIORITIES.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
                    </select>
                </label>
                <label>Due date<input type="date" value={draft.dueDate ?? ''} onChange={(e) => onDraft({ dueDate: e.target.value || null })} /></label>
                <label>Assigned to
                    <select value={assignee} onChange={(e) => onAssignee(e.target.value)}>
                        <option value="">Nobody</option>
                        {project.members.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
                    </select>
                </label>
            </div>
        </>
    );
}

export const splitTags = (value: string) => value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);

export function NewTask({
    projects,
    initial,
    projectId,
    onClose,
    onSaved,
}: {
    projects: ProjectWithTeam[];
    initial: TaskDraft;
    projectId?: string;
    onClose: () => void;
    onSaved: () => void;
}) {
    const writable = projects.filter((p) => p.role !== 'viewer' && !p.archived);
    const [target, setTarget] = useState(projectId ?? writable[0]?._id ?? '');
    const [draft, setDraft] = useState(initial);
    const [assignee, setAssignee] = useState('');
    const [tags, setTags] = useState(initial.tags.join(', '));
    const [saving, setSaving] = useState(false);
    const project = writable.find((p) => p._id === target);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api.createTask(target, { ...draft, tags: splitTags(tags), assignee: assignee || null });
            onSaved();
        } catch (error) {
            oops(error);
            setSaving(false);
        }
    };

    return (
        <Modal title="New task" onClose={onClose}>
            {!project ? (
                <p className="muted">Create a project first: every task lives in one.</p>
            ) : (
                <form onSubmit={submit} className="form">
                    {!projectId && (
                        <label>Project
                            <select value={target} onChange={(e) => { setTarget(e.target.value); setAssignee(''); }}>
                                {writable.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                            </select>
                        </label>
                    )}
                    <TaskFields draft={draft} assignee={assignee} project={project} onDraft={(patch) => setDraft((d) => ({ ...d, ...patch }))} onAssignee={setAssignee} />
                    <label>Tags (comma separated)<input value={tags} onChange={(e) => setTags(e.target.value)} /></label>
                    <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Create task'}</button>
                </form>
            )}
        </Modal>
    );
}
