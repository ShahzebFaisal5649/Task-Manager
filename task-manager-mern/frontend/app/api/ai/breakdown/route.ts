import { breakdown } from '@/lib/gemini';
import { body, handle, ok, requireUser } from '@/lib/http';
import { text } from '@/lib/validate';

export const POST = handle(async (request) => {
    await requireUser(request);
    const data = await body(request);
    return ok(await breakdown(text(data.title, 'Title', 200, true), text(data.description, 'Description', 1000)));
});
