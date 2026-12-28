import { handle, ok, requireUser } from '@/lib/http';
import Task from '@/lib/models/Task';

/** The signed-in user's most recently created tasks. */
export const GET = handle(async (request) => {
    const user = await requireUser(request);
    return ok(await Task.find({ owner: user._id }).sort({ createdAt: -1 }).limit(6));
});
