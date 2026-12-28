import { handle, ok, requireUser } from '@/lib/http';

export const GET = handle(async (request) => {
    const user = await requireUser(request);
    return ok({ _id: user._id, name: user.name, email: user.email });
});
