'use client';

import { type FormEvent, useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '@/lib/api';
import { PRIORITIES, type Priority, type Status, STATUS_LABEL, STATUSES, type TaskDraft } from '@/lib/types';
import { Modal } from './Modal';

export const EMPTY_DRAFT: TaskDraft = {
    title: '',
    description: '',
    status: 'todo',
    priority: 'medium',
    dueDate: null,
    tags: [],
    subtasks: [],
};

interface Props {
    heading: string;
    initial: TaskDraft;
    onClose: () => void;
    onSave: (draft: TaskDraft) => Promise<void>;
    onDelete?: () => void;
}

export function TaskModal({ heading, initial, onClose, onSave, onDelete }: Props) {
    const [draft, setDraft] = useState<TaskDraft>(initial);
    const [tags, setTags] = useState(initial.tags.join(', '));
    const [step, setStep] = useState('');
    const [saving, setSaving] = useState(false);
    const [thinking, setThinking] = useState(false);
    const set = (patch: Partial<TaskDraft>) => setDraft((d) => ({ ...d, ...patch }));

    const addSteps = (titles: string[]) =>
        setDraft((d) => ({ ...d, subtasks: [...d.subtasks, ...titles.map((title) => ({ title, completed: false }))] }));

    const addStep = () => {
        if (step.trim()) addSteps([step.trim()]);
        setStep('');
    };

    const suggest = async () => {
        if (!draft.title.trim()) return toast.error('Give the task a title first');
        setThinking(true);
        try {
            const { subtasks } = await api.breakdown(draft.title, draft.description);
            if (subtasks.length) addSteps(subtasks);
            else toast('No steps found. List them in the description, or set GEMINI_API_KEY on the server.');
        } catch (error) {
            toast.error((error as Error).message);
        } finally {
            setThinking(false);
        }
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await onSave({ ...draft, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) });
        } catch (error) {
            toast.error((error as Error).message);
            setSaving(false);
        }
    };

    return (
        <Modal title={heading} onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <label className="label">
                    Title
                    <input className="input" required maxLength={200} autoFocus value={draft.title} onChange={(e) => set({ title: e.target.value })} />
                </label>
                <label className="label">
                    Description
                    <textarea className="input" rows={3} maxLength={1000} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="label">
                        Status
                        <select className="input" value={draft.status} onChange={(e) => set({ status: e.target.value as Status })}>
                            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                        </select>
                    </label>
                    <label className="label">
                        Priority
                        <select className="input" value={draft.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>
                            {PRIORITIES.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
                        </select>
                    </label>
                    <label className="label">
                        Due date
                        <input type="date" className="input" value={draft.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value || null })} />
                    </label>
                </div>
                <label className="label">
                    Tags (comma separated)
                    <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} />
                </label>

                <fieldset className="space-y-2">
                    <div className="flex items-center justify-between">
                        <legend className="label">Steps</legend>
                        <button type="button" className="btn-ghost !text-indigo-300" onClick={suggest} disabled={thinking}>
                            {thinking ? 'Thinking…' : '✨ Suggest steps'}
                        </button>
                    </div>
                    {draft.subtasks.map((s, i) => (
                        <div key={i} className="flex items-center gap-2 text-sm">
                            <label className="flex flex-1 items-center gap-2">
                                <input
                                    type="checkbox"
                                    checked={s.completed}
                                    onChange={() => set({ subtasks: draft.subtasks.map((x, n) => (n === i ? { ...x, completed: !x.completed } : x)) })}
                                />
                                <span className={s.completed ? 'text-slate-500 line-through' : ''}>{s.title}</span>
                            </label>
                            <button type="button" aria-label={`Remove step ${s.title}`} className="btn-ghost" onClick={() => set({ subtasks: draft.subtasks.filter((_, n) => n !== i) })}>✕</button>
                        </div>
                    ))}
                    <div className="flex gap-2">
                        <input
                            aria-label="New step"
                            placeholder="Add a step"
                            className="input !mt-0"
                            maxLength={200}
                            value={step}
                            onChange={(e) => setStep(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addStep();
                                }
                            }}
                        />
                        <button type="button" className="btn-secondary" onClick={addStep}>Add</button>
                    </div>
                </fieldset>

                <div className="flex justify-between gap-3 pt-2">
                    {onDelete ? <button type="button" className="btn-secondary !text-red-300" onClick={onDelete}>Delete</button> : <span />}
                    <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save task'}</button>
                </div>
            </form>
        </Modal>
    );
}
