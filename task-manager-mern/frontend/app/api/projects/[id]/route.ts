import { body, type Context, handle, ok, requireProject, touchProject } from '@/lib/http';
import Task from '@/lib/models/Task';
import { projectFields } from '@/lib/validate';

export const GET = handle(async (request, context: Context) => {
    const { project } = await requireProject(request, context);
    return ok(project);
});

export const PUT = handle(async (request, context: Context) => {
    const { project } = await requireProject(request, context);
    project.set(projectFields(await body(request), true));
    await project.save();
    await touchProject(project._id);
    return ok(project);
});

export const DELETE = handle(async (request, context: Context) => {
    const { project } = await requireProject(request, context);
    await Task.deleteMany({ project: project._id });
    await project.deleteOne();
    return ok({ message: 'Project deleted' });
});
