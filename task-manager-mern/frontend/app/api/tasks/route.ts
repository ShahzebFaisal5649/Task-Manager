import { handle, ok, requireUser } from '@/lib/http';
import Task from '@/lib/models/Task';

/** All of the signed-in user's tasks, newest first (capped). */
export const GET = handle(async (request) => {
    const user = await requireUser(request);
    return ok(await Task.find({ owner: user._id }).sort({ createdAt: -1 }).limit(500));
});
