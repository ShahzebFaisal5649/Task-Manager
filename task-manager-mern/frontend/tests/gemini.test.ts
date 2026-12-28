import { afterEach, describe, expect, it, vi } from 'vitest';
import { breakdown, draftTask } from '@/lib/gemini';

const reply = (text: string) =>
    vi.fn().mockResolvedValue(Response.json({ candidates: [{ content: { parts: [{ text }] } }] }));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe('draftTask', () => {
    it('uses the local parser when no key is set, without calling out', async () => {
        vi.stubEnv('GEMINI_API_KEY', '');
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        const { source, draft } = await draftTask('Pay rent tomorrow', '2026-03-02');
        expect(source).toBe('local');
        expect(draft.dueDate).toBe('2026-03-03');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('takes valid fields from Gemini and rejects invalid ones', async () => {
        vi.stubEnv('GEMINI_API_KEY', 'test-key');
        vi.stubGlobal('fetch', reply('{"title":"Pay the rent","priority":"sky-high","dueDate":"soon","tags":["home",7]}'));
        const { source, draft } = await draftTask('Pay rent tomorrow', '2026-03-02');
        expect(source).toBe('gemini');
        expect(draft).toMatchObject({ title: 'Pay the rent', priority: 'medium', dueDate: null, tags: ['home'] });
    });

    it('falls back when Gemini fails', async () => {
        vi.stubEnv('GEMINI_API_KEY', 'test-key');
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 500 })));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect((await draftTask('Pay rent tomorrow', '2026-03-02')).source).toBe('local');
    });
});

describe('breakdown without a key', () => {
    it('splits a list written in the task, and returns nothing otherwise', async () => {
        vi.stubEnv('GEMINI_API_KEY', '');
        expect((await breakdown('Party: book venue, send invites and order food', '')).subtasks).toEqual([
            'Book venue',
            'Send invites',
            'Order food',
        ]);
        expect((await breakdown('Tidy the desk', '')).subtasks).toEqual([]);
    });
});
