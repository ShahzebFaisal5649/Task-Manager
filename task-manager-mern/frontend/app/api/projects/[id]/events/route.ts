import { type Context, handle, requireProject } from '@/lib/http';
import Project from '@/lib/models/Project';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const INTERVAL_MS = 1000;
const LIFETIME_MS = 50_000; // end before a serverless time limit; the browser reconnects

/**
 * Server-sent events with the board's version number. It reads the version from
 * the database, so it also works when several server instances are running.
 */
export const GET = handle(async (request, context: Context) => {
    const { project } = await requireProject(request, context);
    const encoder = new TextEncoder();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;

    const stream = new ReadableStream({
        start(controller) {
            const started = Date.now();
            let sent = -1;
            const stop = () => {
                if (closed) return;
                closed = true;
                clearTimeout(timer);
                controller.close();
            };
            const tick = async () => {
                try {
                    const current = await Project.findById(project._id, 'version').lean();
                    if (closed) return;
                    const version = current ? (current.version ?? 0) : null;
                    if (version !== sent) {
                        sent = version ?? sent;
                        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ version })}\n\n`));
                    } else {
                        controller.enqueue(encoder.encode(': ping\n\n'));
                    }
                    if (!current || Date.now() - started > LIFETIME_MS) return stop();
                    timer = setTimeout(tick, INTERVAL_MS);
                } catch {
                    stop();
                }
            };
            request.signal.addEventListener('abort', stop);
            void tick();
        },
        cancel() {
            closed = true;
            clearTimeout(timer);
        },
    });

    return new Response(stream, {
        headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' },
    });
});
