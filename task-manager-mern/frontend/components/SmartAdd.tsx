'use client';

import { type FormEvent, useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '@/lib/api';
import { formatDue, localToday } from '@/lib/dates';
import type { Source } from '@/lib/gemini';
import type { TaskDraft } from '@/lib/types';
import { PRIORITY_STYLE } from './TaskCard';

interface Props {
    projectId: string;
    onAdd: (draft: TaskDraft) => Promise<void>;
    onEdit: (draft: TaskDraft) => void;
}

export function SmartAdd({ projectId, onAdd, onEdit }: Props) {
    const [text, setText] = useState('');
    const [result, setResult] = useState<{ draft: TaskDraft; source: Source } | null>(null);
    const [busy, setBusy] = useState(false);

    const reset = () => {
        setText('');
        setResult(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!text.trim() || busy) return;
        setBusy(true);
        try {
            if (result) {
                await onAdd(result.draft);
                reset();
            } else {
                setResult(await api.parse(projectId, text, localToday()));
            }
        } catch (error) {
            toast.error((error as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="card mb-5 p-3">
            <div className="flex flex-col gap-2 sm:flex-row">
                <input
                    aria-label="Describe a task in plain English"
                    placeholder="Try: Email the venue next Friday, high priority #events"
                    className="input !mt-0"
                    maxLength={500}
                    value={text}
                    onChange={(e) => {
                        setText(e.target.value);
                        setResult(null);
                    }}
                />
                <button className="btn-primary shrink-0" disabled={busy || !text.trim()}>
                    {busy ? 'Working…' : result ? 'Add task' : 'Preview'}
                </button>
            </div>
            {result && (
                <div role="status" className="mt-3 flex flex-wrap items-center gap-2 px-1 text-sm">
                    <strong className="font-medium">{result.draft.title}</strong>
                    <span className={`chip ${PRIORITY_STYLE[result.draft.priority]}`}>{result.draft.priority}</span>
                    <span className="chip">{result.draft.dueDate ? `Due ${formatDue(result.draft.dueDate)}` : 'No due date'}</span>
                    {result.draft.tags.map((tag) => (
                        <span key={tag} className="chip !text-indigo-300">#{tag}</span>
                    ))}
                    <span className="ml-auto text-xs text-slate-500">
                        Read by {result.source === 'gemini' ? 'Gemini' : 'the built-in parser'}
                    </span>
                    <button type="button" className="btn-ghost" onClick={() => { onEdit(result.draft); reset(); }}>Edit details</button>
                    <button type="button" className="btn-ghost" onClick={() => setResult(null)}>Cancel</button>
                </div>
            )}
        </form>
    );
}
