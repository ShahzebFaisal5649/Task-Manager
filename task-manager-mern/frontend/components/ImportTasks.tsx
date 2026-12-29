'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { type ImportRow, readTaskCsv } from '@/lib/csv';
import { Modal } from './ui';

export function ImportTasks({ projectId, onClose, onDone }: { projectId: string; onClose: () => void; onDone: (added: number) => void }) {
    const [rows, setRows] = useState<ImportRow[]>([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const read = async (file?: File) => {
        setRows([]);
        setError('');
        if (!file) return;
        try {
            if (file.size > 90_000) throw new Error('That file is too large. Split it into files under 90 KB.');
            const found = readTaskCsv(await file.text());
            if (!found.length) throw new Error('The file has no tasks in it.');
            setRows(found);
        } catch (problem) {
            setError((problem as Error).message);
        }
    };

    const send = async () => {
        setBusy(true);
        setError('');
        try {
            onDone((await api.importTasks(projectId, rows)).added);
        } catch (problem) {
            setError((problem as Error).message);
            setBusy(false);
        }
    };

    return (
        <Modal title="Import tasks from CSV" onClose={onClose}>
            <div className="form">
                <p className="muted small">
                    The first row names the columns: Title, and if you like Status, Priority, Due date (2027-01-31), Tags, Description and
                    Assignee (a name or email of someone in this project). A board exported from TaskFlow imports as it is. Up to 200 tasks.
                </p>
                <label>CSV file<input type="file" accept=".csv,text/csv" onChange={(e) => read(e.target.files?.[0])} /></label>
                {error && <p className="alert" role="alert">{error}</p>}
                {rows.length > 0 && (
                    <>
                        <ul className="steps">
                            {rows.slice(0, 6).map((r, i) => <li key={i} className="small">{r.title || '(no title)'}</li>)}
                            {rows.length > 6 && <li className="small muted">and {rows.length - 6} more</li>}
                        </ul>
                        <button className="btn primary" disabled={busy} onClick={send}>Add {rows.length} {rows.length === 1 ? 'task' : 'tasks'}</button>
                    </>
                )}
            </div>
        </Modal>
    );
}
