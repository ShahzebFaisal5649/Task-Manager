import Link from 'next/link';
import { localToday } from '@/lib/dates';
import type { ProjectWithTeam, Task } from '@/lib/types';
import { Avatar, Ring, StageBar } from './ui';

export function ProjectCard({ project, tasks }: { project: ProjectWithTeam; tasks: Task[] }) {
    const today = localToday();
    const done = tasks.filter((t) => t.status === 'done').length;
    const late = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < today).length;
    return (
        <Link href={`/project/${project._id}`} className="project-card">
            <header>
                <span style={{ background: project.color }}>{project.key}</span>
                <div>
                    <h3>{project.name}</h3>
                    <span className="small muted">Your role: {project.role}</span>
                </div>
                <Ring done={done} total={tasks.length} size={52} color={project.color} />
            </header>
            <p>{project.description || 'No description'}</p>
            <StageBar tasks={tasks} />
            <footer>
                <span className="small muted">{done} of {tasks.length} done</span>
                {late > 0 && <span className="chip late">{late} overdue</span>}
                <span className="faces">{project.members.slice(0, 5).map((m) => <Avatar key={m._id} name={m.name} color={m.color} size={28} />)}</span>
            </footer>
        </Link>
    );
}
