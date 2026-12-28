import { isValidObjectId } from 'mongoose';
import type { NextRequest } from 'next/server';
import { readToken } from './auth';
import connectDB from './db';
import Project from './models/Project';
import User from './models/User';
import { InputError } from './validate';

export class HttpError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

export const ok = (data: unknown, status = 200) => Response.json({ success: true, data }, { status });
const fail = (message: string, status: number) => Response.json({ success: false, message }, { status });

export type Context = { params: Promise<{ id: string }> };

/** Connects to the database and turns thrown errors into JSON without leaking internals. */
export function handle<A extends unknown[]>(fn: (request: NextRequest, ...args: A) => Promise<Response>) {
    return async (request: NextRequest, ...args: A) => {
        try {
            await connectDB();
            return await fn(request, ...args);
        } catch (error) {
            if (error instanceof HttpError) return fail(error.message, error.status);
            if (error instanceof InputError) return fail(error.message, 400);
            console.error(error);
            return fail('Something went wrong on the server', 500);
        }
    };
}

export async function body(request: NextRequest): Promise<Record<string, unknown>> {
    const data = await request.json().catch(() => null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InputError('Expected a JSON object');
    return data;
}

export async function requireUser(request: NextRequest) {
    const id = readToken(request.headers.get('authorization'));
    const user = id && isValidObjectId(id) ? await User.findById(id) : null;
    if (!user) throw new HttpError(401, 'Not signed in');
    return user;
}

export async function routeId(context: Context, what: string) {
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw new HttpError(404, `${what} not found`);
    return id;
}

/** The signed-in user's project named by the route, or 404. */
export async function requireProject(request: NextRequest, context: Context) {
    const user = await requireUser(request);
    const project = await Project.findOne({ _id: await routeId(context, 'Project'), owner: user._id });
    if (!project) throw new HttpError(404, 'Project not found');
    return { user, project };
}

export const touchProject = (id: unknown) => Project.updateOne({ _id: id }, { $inc: { version: 1 } });
