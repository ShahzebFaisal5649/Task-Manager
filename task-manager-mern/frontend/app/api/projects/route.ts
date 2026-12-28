import { body, handle, ok, requireUser } from '@/lib/http';
import Project from '@/lib/models/Project';
import Task from '@/lib/models/Task';
import { projectFields } from '@/lib/validate';

export const GET = handle(async (request) => {
    const user = await requireUser(request);
    const [projects, groups] = await Promise.all([
        Project.find({ owner: user._id }).sort({ createdAt: -1 }).lean(),
        Task.aggregate<{ _id: { project: unknown; status: string }; n: number }>([
            { $match: { owner: user._id } },
            { $group: { _id: { project: '$project', status: '$status' }, n: { $sum: 1 } } },
        ]),
    ]);

    return ok(
        projects.map((project) => {
            const counts: Record<string, number> = { todo: 0, 'in-progress': 0, done: 0 };
            for (const group of groups) {
                if (String(group._id.project) === String(project._id)) counts[group._id.status] = group.n;
            }
            return { ...project, counts };
        }),
    );
});

export const POST = handle(async (request) => {
    const user = await requireUser(request);
    const fields = projectFields(await body(request));
    return ok(await Project.create({ ...fields, owner: user._id }), 201);
});
