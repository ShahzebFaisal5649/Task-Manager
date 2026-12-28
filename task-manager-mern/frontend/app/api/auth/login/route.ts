import bcrypt from 'bcryptjs';
import { signToken } from '@/lib/auth';
import { body, handle, HttpError, ok } from '@/lib/http';
import User from '@/lib/models/User';
import { text } from '@/lib/validate';

export const POST = handle(async (request) => {
    const data = await body(request);
    const email = text(data.email, 'Email', 120, true);
    const password = typeof data.password === 'string' ? data.password : '';

    // Older accounts may have been stored with capital letters, so try both spellings.
    const user =
        (await User.findOne({ email: email.toLowerCase() }).select('+password')) ??
        (await User.findOne({ email }).select('+password'));
    if (!user || !(await bcrypt.compare(password, user.password))) {
        throw new HttpError(401, 'Wrong email or password');
    }

    return ok({ _id: user._id, name: user.name, email: user.email, token: signToken(String(user._id)) });
});
