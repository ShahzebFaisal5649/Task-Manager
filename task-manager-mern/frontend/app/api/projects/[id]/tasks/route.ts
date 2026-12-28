import { body, type Context, handle, ok, requireProject, touchProject } from '@/lib/http';
import Task from '@/lib/models/Task';
import { taskFields } from '@/lib/validate';

export const GET = handle(async (request, context: Context) => {
    const { project } = await requireProject(request, context);
    return ok(await Task.find({ project: project._id }).sort({ order: 1, createdAt: -1 }));
});

export const POST = handle(async (request, context: Context) => {
    const { user, project } = await requireProject(request, context);
    const fields = taskFields(await body(request));
    const last = await Task.findOne({ project: project._id, status: fields.status }).sort({ order: -1 });
    const task = await Task.create({
        ...fields,
        project: project._id,
        owner: user._id,
        order: last ? last.order + 1 : 0,
    });
    await touchProject(project._id);
    return ok(task, 201);
});
