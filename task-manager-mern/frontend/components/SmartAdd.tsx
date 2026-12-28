'use client';

import { type FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import { formatDue, localToday } from '@/lib/dates';
import type { Source } from '@/lib/gemini';
import type { TaskDraft } from '@/lib/types';
import { oops, toast } from './ui';

interface Props {
    projectId: string;
    onAdded: () => Promise<void>;
    onEdit: (draft: TaskDraft) => void;
}

export function SmartAdd({ projectId, onAdded, onEdit }: Props) {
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
                await api.createTask(projectId, result.draft);
                reset();
                await onAdded();
                toast('Task added');
            } else {
                setResult(await api.parse(projectId, text, localToday()));
            }
        } catch (error) {
            oops(error);
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="smart">
            <div className="inline">
                <input
                    aria-label="Describe a task in plain English"
                    placeholder="Try: Email the venue next Friday, high priority #events"
                    maxLength={500}
                    value={text}
                    onChange={(e) => {
                        setText(e.target.value);
                        setResult(null);
                    }}
                />
                <button className="btn primary" disabled={busy || !text.trim()}>{busy ? 'Working…' : result ? 'Add task' : 'Preview'}</button>
            </div>
            {result && (
                <div role="status" className="smart-result">
                    <strong>{result.draft.title}</strong>
                    <span className={`priority ${result.draft.priority}`}>{result.draft.priority}</span>
                    <span className="chip">{result.draft.dueDate ? `Due ${formatDue(result.draft.dueDate)}` : 'No due date'}</span>
                    {result.draft.tags.map((tag) => <span key={tag} className="chip tag">#{tag}</span>)}
                    <span className="muted small grow">Read by {result.source === 'gemini' ? 'Gemini' : 'the built-in parser'}</span>
                    <button type="button" className="btn ghost" onClick={() => { onEdit(result.draft); reset(); }}>Edit details</button>
                    <button type="button" className="btn ghost" onClick={() => setResult(null)}>Cancel</button>
                </div>
            )}
        </form>
    );
}
