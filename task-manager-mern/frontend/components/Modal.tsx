'use client';

import { type ReactNode, useEffect, useRef } from 'react';

/** A native dialog: focus trapping, Escape and the backdrop come from the browser. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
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
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            className="m-auto max-h-[90dvh] w-[min(32rem,calc(100vw-2rem))] rounded-md border border-ink bg-surface p-6 text-ink shadow-xl backdrop:bg-ink/60"
        >
            <div className="mb-5 flex items-center justify-between">
                <h2 className="text-lg font-semibold">{title}</h2>
                <button type="button" onClick={onClose} aria-label="Close" className="btn-ghost text-xl leading-none">×</button>
            </div>
            {children}
        </dialog>
    );
}
