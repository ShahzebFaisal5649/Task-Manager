import type { Priority, Status } from '@/lib/types';
import { isDate } from '@/lib/validate';
import type { Query } from './db';
import { createProject } from './routes/projects';
import { insertTask } from './routes/tasks';

type Seed = [string, Status, Priority, number | null, string[], string[]?];

const PROJECTS: { name: string; description: string; color: string; tasks: Seed[] }[] = [
    {
        name: 'Studio website',
        description: 'New site for a photography studio',
        color: '#2443b8',
        tasks: [
            ['Write copy for the services page', 'todo', 'medium', 3, ['copy']],
            ['Choose twelve portfolio photos', 'todo', 'high', 1, ['design']],
            ['Set up the contact form', 'todo', 'low', 12, ['build']],
            ['Draft the page layouts', 'in-progress', 'high', -1, ['design'], ['Home', 'Portfolio', 'Contact']],
            ['Compress the gallery images', 'in-progress', 'medium', 5, ['build']],
            ['Check the pages on a phone', 'review', 'medium', 4, ['build']],
            ['Register the domain name', 'done', 'medium', -6, []],
            ['Agree the sitemap', 'done', 'low', -9, []],
        ],
    },
    {
        name: 'Autumn open day',
        description: 'Venue, invitations and catering',
        color: '#0f6b63',
        tasks: [
            ['Confirm the caterer', 'todo', 'high', 2, ['food']],
            ['Print name badges', 'todo', 'low', 16, []],
            ['Send invitations', 'in-progress', 'high', 0, ['guests'], ['Collect addresses', 'Write the wording', 'Send']],
            ['Plan the room layout', 'review', 'medium', 9, ['venue']],
            ['Book the hall', 'done', 'high', -12, ['venue']],
        ],
    },
    {
        name: 'Flat move',
        description: 'Everything before the keys are handed back',
        color: '#96610f',
        tasks: [
            ['Cancel the broadband', 'todo', 'medium', 6, []],
            ['Book a van', 'todo', 'high', -2, ['transport']],
            ['Pack the books', 'in-progress', 'low', null, []],
            ['Photograph the meter readings', 'todo', 'medium', 14, []],
            ['Give notice to the landlord', 'done', 'high', -20, []],
        ],
    },
];

/** Starter projects for an empty workspace, dated around the visitor's own today. */
export async function addExample(query: Query, userId: number, today: string) {
    const base = Date.parse(`${isDate(today) ? today : new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    for (const { tasks, ...fields } of [...PROJECTS].reverse()) {
        const home = await createProject(query, userId, fields);
        for (const [title, status, priority, due, tags, steps = []] of tasks) {
            const { row } = await insertTask(
                query,
                home.id,
                userId,
                {
                    title,
                    description: '',
                    status,
                    priority,
                    tags,
                    dueDate: due === null ? null : new Date(base + due * 86_400_000).toISOString().slice(0, 10),
                    subtasks: steps.map((s, i) => ({ title: s, completed: i === 0 })),
                },
                due !== null && due >= 0 && priority !== 'low' ? userId : null,
            );
            // Finished examples are dated in the past, so the charts have a history to show.
            if (status === 'done' && due !== null) {
                await query(
                    `update taskflow.tasks set created_at = now() - make_interval(days => $2), completed_at = now() - make_interval(days => $3)
                     where id = $1`,
                    [row.id, 6 - due, 1 - due],
                );
            }
        }
    }
}
