import { moveTask } from '@/lib/board';
import { body, type Context, handle, HttpError, ok, requireProject, touchProject } from '@/lib/http';
import Task from '@/lib/models/Task';
import type { Status } from '@/lib/types';
import { InputError, isStatus } from '@/lib/validate';

/** Persists a drag and drop: put `taskId` at position `index` of the `status` column. */
export const PUT = handle(async (request, context: Context) => {
    const { project } = await requireProject(request, context);
    const { taskId, status, index } = await body(request);
    if (typeof taskId !== 'string' || !isStatus(status) || !Number.isInteger(index)) {
        throw new InputError('taskId, status and index are required');
    }

    const docs = await Task.find({ project: project._id }, 'status order').lean();
    const before = docs.map((d) => ({ _id: String(d._id), status: d.status as Status, order: d.order }));
    if (!before.some((t) => t._id === taskId)) throw new HttpError(404, 'Task not found');

    const changed = moveTask(before, taskId, status, index as number).filter(
        (task, i) => task.status !== before[i].status || task.order !== before[i].order,
    );
    if (changed.length) {
        await Task.bulkWrite(
            changed.map((t) => ({
                updateOne: { filter: { _id: t._id }, update: { $set: { status: t.status, order: t.order } } },
            })),
        );
        await touchProject(project._id);
    }
    return ok({ changed: changed.length });
});
