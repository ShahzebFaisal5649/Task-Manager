'use client';

import { type CSSProperties, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { type Status, STATUS_LABEL, STATUSES } from '@/lib/types';
import { Icon } from './Icon';

export function LogoMark({ size = 30 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#1f6b52" />
            <rect x="6" y="8" width="5" height="16" rx="1.5" fill="#fff" />
            <rect x="13.500" y="8" width="5" height="11" rx="1.500" fill="#fff" />
            <rect x="21" y="8" width="5" height="7" rx="1.500" fill="#f2b23a" />
        </svg>
    );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
    return (
        <div role="status" className="loading">
            <span className="loading-cards" aria-hidden="true"><i /><i /><i /></span>
            <span className="sr-only">{label}</span>
        </div>
    );
}

export function Avatar({ name, color, size = 28 }: { name: string; color: string; size?: number }) {
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
    return (
        <span className="avatar" style={{ background: color, width: size, height: size, fontSize: size * 0.4 }} title={name}>
            {initials}
        </span>
    );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className="empty">
            <span className="empty-art" aria-hidden="true"><i /><i /><i /><i /></span>
            <h3>{title}</h3>
            {children}
        </div>
    );
}

/* ---------- Toasts ---------- */

type Toast = { id: number; text: string; bad: boolean };
let toasts: Toast[] = [];
const listeners = new Set<() => void>();
const emit = (next: Toast[]) => {
    toasts = next;
    listeners.forEach((fn) => fn());
};
let counter = 0;

export function toast(text: string, bad = false) {
    const id = ++counter;
    emit([...toasts.slice(-2), { id, text, bad }]);
    setTimeout(() => emit(toasts.filter((t) => t.id !== id)), bad ? 6000 : 3200);
}
export const oops = (error: unknown) => toast((error as Error).message, true);

const NONE: Toast[] = [];

export function Toaster() {
    const list = useSyncExternalStore(
        (fn) => {
            listeners.add(fn);
            return () => void listeners.delete(fn);
        },
        () => toasts,
        () => NONE,
    );
    return (
        <div className="toasts" aria-live="polite">
            {list.map((t) => (
                <p key={t.id} className={t.bad ? 'toast bad' : 'toast'}>{t.text}</p>
            ))}
        </div>
    );
}

/* ---------- Dialogs ---------- */

/** A native dialog: focus trapping, Escape and the backdrop come from the browser. */
export function Modal({ title, onClose, children, side = false }: { title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        if (dialog && !dialog.open) dialog.showModal();
        return () => dialog?.close();
    }, []);
    return (
        <dialog
            ref={ref}
            aria-label={title}
            className={side ? 'drawer' : 'modal'}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            onMouseDown={(e) => e.target === ref.current && onClose()}
        >
            <div className="dialog-body">
                <header className="dialog-head">
                    <h2>{title}</h2>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
                </header>
                {children}
            </div>
        </dialog>
    );
}

/* ---------- Motion ---------- */

/** Slides content up the first time it scrolls into view. */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        const watcher = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setSeen(true);
                    watcher.disconnect();
                }
            },
            { rootMargin: '0px 0px -8% 0px' },
        );
        watcher.observe(ref.current!);
        return () => watcher.disconnect();
    }, []);
    return (
        <div ref={ref} className={`reveal ${seen ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
            {children}
        </div>
    );
}

export function CountUp({ value, suffix = '' }: { value: number; suffix?: string }) {
    const [shown, setShown] = useState(0);
    const from = useRef(0);
    useEffect(() => {
        const start = from.current;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let frame = 0;
        let began: number | null = null;
        const step = (time: number) => {
            began ??= time;
            const t = reduced ? 1 : Math.min(1, (time - began) / 700);
            const next = Math.round(start + (value - start) * (1 - (1 - t) ** 3));
            from.current = next;
            setShown(next);
            if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [value]);
    return <>{shown}{suffix}</>;
}

export function Progress({ done, total, color }: { done: number; total: number; color: string }) {
    const percent = total ? Math.round((done / total) * 100) : 0;
    return (
        <div className="progress" role="img" aria-label={`${done} of ${total} done`}>
            <i style={{ width: `${percent}%`, background: color }} />
        </div>
    );
}

export function Ring({ done, total, size = 56, color = 'var(--accent)' }: { done: number; total: number; size?: number; color?: string }) {
    const percent = total ? Math.round((done / total) * 100) : 0;
    const radius = (size - 7) / 2;
    const around = 2 * Math.PI * radius;
    return (
        <span className="ring" role="img" aria-label={`${percent}% done`}>
            <svg width={size} height={size} aria-hidden="true">
                <circle className="track" cx={size / 2} cy={size / 2} r={radius} />
                {percent > 0 && (
                    <circle className="value" cx={size / 2} cy={size / 2} r={radius} stroke={color} strokeDasharray={around} strokeDashoffset={around * (1 - percent / 100)} style={{ '--around': around } as CSSProperties} />
                )}
            </svg>
            <b aria-hidden="true">{percent}%</b>
        </span>
    );
}

/** A project's tasks split by stage. */
export function StageBar({ tasks, tall = false }: { tasks: { status: Status }[]; tall?: boolean }) {
    return (
        <div className={tall ? 'stacked tall' : 'stacked'} role="img" aria-label={STATUSES.map((s) => `${tasks.filter((t) => t.status === s).length} ${STATUS_LABEL[s].toLowerCase()}`).join(', ')}>
            {STATUSES.map((s) => {
                const n = tasks.filter((t) => t.status === s).length;
                return n ? <i key={s} className={`seg-${s}`} style={{ flexGrow: n }} /> : null;
            })}
        </div>
    );
}

/* ---------- Theme ---------- */

export function setTheme(theme: 'light' | 'dark') {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('taskflow:theme', theme);
    window.dispatchEvent(new Event('taskflow:theme'));
}

export function useTheme() {
    return useSyncExternalStore(
        (fn) => {
            window.addEventListener('taskflow:theme', fn);
            return () => window.removeEventListener('taskflow:theme', fn);
        },
        () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
        () => 'light' as const,
    );
}
