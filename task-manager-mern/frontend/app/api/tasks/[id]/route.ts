import { body, type Context, handle, HttpError, ok, requireUser, routeId, touchProject } from '@/lib/http';
import Task from '@/lib/models/Task';
import { taskFields } from '@/lib/validate';

async function ownTask(request: Parameters<typeof requireUser>[0], context: Context) {
    const user = await requireUser(request);
    const task = await Task.findOne({ _id: await routeId(context, 'Task'), owner: user._id });
    if (!task) throw new HttpError(404, 'Task not found');
    return task;
}

export const GET = handle(async (request, context: Context) => ok(await ownTask(request, context)));

export const PUT = handle(async (request, context: Context) => {
    const task = await ownTask(request, context);
    const fields = taskFields(await body(request), true);
    if (fields.status && fields.status !== task.status) {
        const last = await Task.findOne({ project: task.project, status: fields.status }).sort({ order: -1 });
        task.order = last ? last.order + 1 : 0;
    }
    task.set(fields);
    await task.save();
    await touchProject(task.project);
    return ok(task);
});

export const DELETE = handle(async (request, context: Context) => {
    const task = await ownTask(request, context);
    await task.deleteOne();
    await touchProject(task.project);
    return ok({ message: 'Task deleted' });
});
