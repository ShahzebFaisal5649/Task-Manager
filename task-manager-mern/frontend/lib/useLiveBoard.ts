'use client';

import { useEffect, useRef, useState } from 'react';
import { authHeaders } from './api';
import { DEMO_KEY, isDemo } from './demo';

/** Listens to the project's event stream and calls `onChange` when the board's version moves. */
export function useLiveBoard(projectId: string, enabled: boolean, onChange: () => void) {
    const [live, setLive] = useState(false);
    const callback = useRef(onChange);

    useEffect(() => {
        callback.current = onChange;
    }, [onChange]);

    useEffect(() => {
        if (!enabled) return;
        if (isDemo()) {
            // Another tab of this browser changing the demo data counts as a live update.
            const changed = (e: StorageEvent) => e.key === DEMO_KEY && callback.current();
            window.addEventListener('storage', changed);
            queueMicrotask(() => setLive(true));
            return () => window.removeEventListener('storage', changed);
        }
        const abort = new AbortController();
        let version: number | null = null;

        const listen = async () => {
            while (!abort.signal.aborted) {
                try {
                    const response = await fetch(`/api/projects/${projectId}/events`, {
                        headers: authHeaders(),
                        signal: abort.signal,
                    });
                    if (response.status === 401 || response.status === 404) break;
                    if (!response.ok || !response.body) throw new Error('No stream');
                    setLive(true);

                    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
                    let buffer = '';
                    for (;;) {
                        const { value, done } = await reader.read();
                        if (done) break;
                        buffer += value;
                        const events = buffer.split('\n\n');
                        buffer = events.pop() ?? '';
                        for (const event of events) {
                            if (!event.startsWith('data: ')) continue;
                            const next = JSON.parse(event.slice(6)).version as number | null;
                            // The first message also reloads, covering changes made while connecting.
                            if (next !== version) callback.current();
                            version = next;
                        }
                    }
                } catch {
                    if (abort.signal.aborted) return;
                    setLive(false);
                }
                await new Promise((resolve) => setTimeout(resolve, 1000));
            }
            setLive(false);
        };

        void listen();
        return () => abort.abort();
    }, [projectId, enabled]);

    return live;
}
