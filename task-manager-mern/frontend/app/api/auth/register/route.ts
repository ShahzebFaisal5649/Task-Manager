import { signToken } from '@/lib/auth';
import { body, handle, HttpError, ok } from '@/lib/http';
import User from '@/lib/models/User';
import { EMAIL_PATTERN, InputError, text } from '@/lib/validate';

export const POST = handle(async (request) => {
    const data = await body(request);
    const name = text(data.name, 'Name', 50, true);
    const email = text(data.email, 'Email', 120, true).toLowerCase();
    const password = typeof data.password === 'string' ? data.password : '';
    if (!EMAIL_PATTERN.test(email)) throw new InputError('Please enter a valid email address');
    if (password.length < 6 || password.length > 72) throw new InputError('Password must be 6 to 72 characters');

    await User.init(); // make sure the unique email index exists
    const user = await User.create({ name, email, password }).catch((error) => {
        if (error?.code === 11000) throw new HttpError(409, 'An account with this email already exists');
        throw error;
    });

    return ok({ _id: user._id, name, email, token: signToken(String(user._id)) }, 201);
});
