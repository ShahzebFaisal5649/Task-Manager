'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useWorkspace } from '@/context/Workspace';
import { api } from '@/lib/api';
import { ago } from '@/lib/dates';
import type { TaskDetail, TaskDraft } from '@/lib/types';
import { splitTags, TaskFields } from './Forms';
import { Icon } from './Icon';
import { Avatar, Modal, oops, Spinner, toast } from './ui';

export function TaskDrawer({ id, onClose }: { id: string; onClose: () => void }) {
    const { data, reload } = useWorkspace();
    const [detail, setDetail] = useState<TaskDetail | null>(null);
    const [draft, setDraft] = useState<TaskDraft | null>(null);
    const [assignee, setAssignee] = useState('');
    const [tags, setTags] = useState('');
    const [step, setStep] = useState('');
    const [comment, setComment] = useState('');
    const [busy, setBusy] = useState(false);

    const fetchDetail = useCallback(async () => {
        const next = await api.task(id);
        setDetail(next);
        return next;
    }, [id]);

    useEffect(() => {
        api.task(id)
            .then((next) => {
                setDetail(next);
                setDraft(next.task);
                setAssignee(next.task.assignee ?? '');
                setTags(next.task.tags.join(', '));
            })
            .catch((error) => {
                oops(error);
                onClose();
            });
    }, [id, onClose]);

    const project = data?.projects.find((p) => p._id === detail?.task.project);
    const readOnly = detail?.role === 'viewer';
    const patch = (next: Partial<TaskDraft>) => setDraft((d) => d && { ...d, ...next });

    const run = async (work: () => Promise<unknown>) => {
        setBusy(true);
        try {
            await work();
        } catch (error) {
            oops(error);
        } finally {
            setBusy(false);
        }
    };

    const save = (e: FormEvent) => {
        e.preventDefault();
        if (!draft) return;
        void run(async () => {
            const { title, description, status, priority, dueDate, subtasks } = draft;
            await api.updateTask(id, { title, description, status, priority, dueDate, subtasks, tags: splitTags(tags), assignee: assignee || null });
            await reload();
            toast('Task saved');
            onClose();
        });
    };

    const suggest = () =>
        run(async () => {
            if (!draft?.title.trim()) return toast('Give the task a title first', true);
            const { subtasks } = await api.breakdown(draft.title, draft.description);
            if (!subtasks.length) return toast('No steps found. List them in the description, separated by commas.');
            patch({ subtasks: [...draft.subtasks, ...subtasks.map((title) => ({ title, completed: false }))] });
        });

    const addStep = () => {
        if (step.trim() && draft) patch({ subtasks: [...draft.subtasks, { title: step.trim(), completed: false }] });
        setStep('');
    };

    const remove = () => {
        if (!confirm(`Delete “${detail!.task.title}”?`)) return;
        void run(async () => {
            await api.deleteTask(id);
            await reload();
            onClose();
        });
    };

    const send = (e: FormEvent) => {
        e.preventDefault();
        if (!comment.trim()) return;
        void run(async () => {
            await api.comment(id, comment);
            setComment('');
            await fetchDetail();
            await reload();
        });
    };

    return (
        <Modal side title={project && detail ? `${project.key}-${detail.task.number}` : 'Task'} onClose={onClose}>
            {!detail || !draft || !project ? (
                <Spinner />
            ) : (
                <>
                    {readOnly && <p className="note">You can read and comment. Only members can change this task.</p>}
                    <form onSubmit={save} className="form">
                        <fieldset disabled={readOnly} className="bare">
                            <TaskFields draft={draft} assignee={assignee} project={project} onDraft={patch} onAssignee={setAssignee} />
                            <label>Tags (comma separated)<input value={tags} onChange={(e) => setTags(e.target.value)} /></label>
                            <div className="steps">
                                <div className="split">
                                    <h3>Steps {draft.subtasks.length > 0 && <span className="muted">{draft.subtasks.filter((s) => s.completed).length}/{draft.subtasks.length}</span>}</h3>
                                    {!readOnly && <button type="button" className="btn ghost" onClick={suggest} disabled={busy}>Suggest steps</button>}
                                </div>
                                {draft.subtasks.map((s, i) => (
                                    <div key={i} className="step">
                                        <label>
                                            <input type="checkbox" checked={s.completed} onChange={() => patch({ subtasks: draft.subtasks.map((x, n) => (n === i ? { ...x, completed: !x.completed } : x)) })} />
                                            <span className={s.completed ? 'struck' : ''}>{s.title}</span>
                                        </label>
                                        {!readOnly && <button type="button" className="icon-btn small" aria-label={`Remove step ${s.title}`} onClick={() => patch({ subtasks: draft.subtasks.filter((_, n) => n !== i) })}><Icon name="close" size={13} /></button>}
                                    </div>
                                ))}
                                {!readOnly && (
                                    <div className="inline">
                                        <input
                                            aria-label="New step"
                                            placeholder="Add a step"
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
                                        <button type="button" className="btn" onClick={addStep}>Add</button>
                                    </div>
                                )}
                            </div>
                        </fieldset>
                        {!readOnly && (
                            <div className="split save-bar">
                                <button type="button" className="btn danger" onClick={remove} disabled={busy}>Delete</button>
                                <button className="btn primary" disabled={busy}>Save task</button>
                            </div>
                        )}
                    </form>

                    <section className="thread">
                        <h3>Comments</h3>
                        {detail.comments.length === 0 && <p className="muted small">No comments yet.</p>}
                        <ul>
                            {detail.comments.map((c) => (
                                <li key={c._id}>
                                    <Avatar name={c.who} color={c.color} />
                                    <div>
                                        <p><strong>{c.who}</strong> <span className="muted small">{ago(c.at)}</span></p>
                                        <p className="prewrap">{c.body}</p>
                                    </div>
                                    {(c.mine || detail.role === 'owner' || detail.role === 'admin') && (
                                        <button className="icon-btn small" aria-label="Delete comment" onClick={() => run(async () => { await api.deleteComment(c._id); await fetchDetail(); await reload(); })}><Icon name="trash" size={14} /></button>
                                    )}
                                </li>
                            ))}
                        </ul>
                        <form onSubmit={send} className="inline">
                            <input aria-label="Write a comment" placeholder="Write a comment" maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
                            <button className="btn" disabled={busy || !comment.trim()}>Comment</button>
                        </form>
                    </section>

                    <section className="history">
                        <h3>History</h3>
                        <ul>
                            {detail.history.map((h) => <li key={h._id}><span><strong>{h.who}</strong> {h.text}</span><span className="muted">{ago(h.at)}</span></li>)}
                        </ul>
                    </section>
                </>
            )}
        </Modal>
    );
}
