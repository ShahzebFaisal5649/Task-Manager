import { draftTask } from '@/lib/gemini';
import { body, type Context, handle, ok, requireProject } from '@/lib/http';
import { isDate, text } from '@/lib/validate';

/** Reads a plain-English sentence into a task draft. Nothing is saved. */
export const POST = handle(async (request, context: Context) => {
    await requireProject(request, context);
    const data = await body(request);
    const sentence = text(data.text, 'Text', 500, true);
    const today = isDate(data.today) ? data.today : new Date().toISOString().slice(0, 10);
    return ok(await draftTask(sentence, today));
});
