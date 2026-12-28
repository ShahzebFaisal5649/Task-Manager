'use client';

import { type FormEvent, useState } from 'react';
import toast from 'react-hot-toast';
import type { ProjectInput } from '@/lib/api';
import { Modal } from './Modal';

export const PROJECT_COLORS: [string, string][] = [
    ['#2341a8', 'Blue'],
    ['#1f6f6b', 'Teal'],
    ['#4f7032', 'Green'],
    ['#a8741a', 'Ochre'],
    ['#a8321f', 'Brick'],
    ['#7a4b63', 'Plum'],
    ['#4a5568', 'Slate'],
    ['#7a5a3a', 'Brown'],
];

interface Props {
    heading: string;
    action: string;
    initial?: ProjectInput;
    onClose: () => void;
    onSave: (input: ProjectInput) => Promise<void>;
}

export function ProjectForm({ heading, action, initial, onClose, onSave }: Props) {
    const [color, setColor] = useState(initial?.color ?? PROJECT_COLORS[0][0]);
    const [saving, setSaving] = useState(false);

    const submit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setSaving(true);
        try {
            await onSave({ name: String(form.get('name')), description: String(form.get('description')), color });
        } catch (error) {
            toast.error((error as Error).message);
            setSaving(false);
        }
    };

    return (
        <Modal title={heading} onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <label className="label">
                    Name
                    <input name="name" className="input" required maxLength={100} autoFocus defaultValue={initial?.name} />
                </label>
                <label className="label">
                    Description
                    <textarea name="description" className="input" rows={3} maxLength={500} defaultValue={initial?.description} />
                </label>
                <fieldset>
                    <legend className="label mb-2">Colour</legend>
                    <div className="flex flex-wrap gap-2">
                        {PROJECT_COLORS.map(([value, name]) => (
                            <button
                                key={value}
                                type="button"
                                aria-label={name}
                                aria-pressed={color === value}
                                onClick={() => setColor(value)}
                                className="h-8 w-8 cursor-pointer rounded ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-ink"
                                style={{ background: value }}
                            />
                        ))}
                    </div>
                </fieldset>
                <button className="btn-primary w-full" disabled={saving}>{saving ? 'Saving…' : action}</button>
            </form>
        </Modal>
    );
}
