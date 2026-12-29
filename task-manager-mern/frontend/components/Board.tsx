'use client';

import {
    closestCorners,
    DndContext,
    type DragEndEvent,
    DragOverlay,
    type DragStartEvent,
    type KeyboardCoordinateGetter,
    KeyboardSensor,
    MouseSensor,
    TouchSensor,
    useDroppable,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState } from 'react';
import { column } from '@/lib/board';
import { type Member, type Status, STATUS_LABEL, STATUSES, type Task } from '@/lib/types';
import { Icon } from './Icon';
import { TaskCard } from './TaskCard';

interface Props {
    tasks: Task[];
    code: string;
    members: Member[];
    readOnly: boolean;
    /** When set, only these tasks are shown; positions are still worked out over the whole column. */
    visible?: Set<string>;
    onMove: (id: string, status: Status, index: number) => void;
    onOpen: (task: Task) => void;
    onAdd: (status: Status) => void;
    onDragging: (dragging: boolean) => void;
}

function SortableCard({ task, onOpen, readOnly, arrival = '', ...card }: { task: Task; code: string; person?: Member; readOnly: boolean; arrival?: string; onOpen: () => void }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task._id, disabled: readOnly });
    return (
        <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}>
            <TaskCard
                task={task}
                {...card}
                onOpen={onOpen}
                {...attributes}
                {...listeners}
                tabIndex={0}
                aria-disabled={false}
                onKeyDown={(e) => {
                    // Enter opens the task; Space picks it up and drops it.
                    if (e.key === 'Enter' && !isDragging) {
                        e.preventDefault(); // or the same key press submits the dialog that opens
                        onOpen();
                    } else listeners?.onKeyDown?.(e);
                }}
                className={isDragging ? 'ghost' : arrival}
            />
        </li>
    );
}

function Column({ status, tasks, hidden, arrived, props }: { status: Status; tasks: Task[]; hidden: number; arrived: ReturnType<typeof useArrivals>; props: Props }) {
    const { setNodeRef, isOver } = useDroppable({ id: status });
    const { code, members, readOnly, onOpen, onAdd } = props;
    return (
        <section aria-label={STATUS_LABEL[status]} data-status={status} className={`lane lane-${status} ${isOver ? 'over' : ''}`}>
            <h2>
                <i />
                {STATUS_LABEL[status]}
                <span>{tasks.length}</span>
                {!readOnly && (
                    <button className="icon-btn small" onClick={() => onAdd(status)} aria-label={`Add a task to ${STATUS_LABEL[status]}`}><Icon name="plus" size={15} /></button>
                )}
            </h2>
            <SortableContext items={tasks.map((t) => t._id)} strategy={verticalListSortingStrategy}>
                <ul ref={setNodeRef}>
                    {tasks.map((task) => (
                        <SortableCard
                            key={task._id}
                            task={task}
                            code={`${code}-${task.number}`}
                            person={members.find((m) => m._id === task.assignee)}
                            readOnly={readOnly}
                            arrival={arrived[task._id]}
                            onOpen={() => onOpen(task)}
                        />
                    ))}
                    {tasks.length === 0 && <li className="lane-empty">{hidden ? `${hidden} hidden by filters` : readOnly ? 'Nothing here' : 'Drop tasks here'}</li>}
                </ul>
            </SortableContext>
        </section>
    );
}

/**
 * Left and right jump to the neighbouring column. The stock sortable movement
 * picks the next card to the side, which can be one in the same column.
 */
const columnKeys = (tasks: Task[]): KeyboardCoordinateGetter => (event, args) => {
    const step = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
    if (!step) return sortableKeyboardCoordinates(event, args);
    event.preventDefault();
    const { over, active, droppableRects } = args.context;
    const id = String(over?.id ?? active?.id);
    const current = tasks.find((t) => t._id === id)?.status ?? (id as Status);
    const next = STATUSES[STATUSES.indexOf(current) + step];
    const rect = next && droppableRects.get(next);
    return rect ? { x: rect.left, y: rect.top } : args.currentCoordinates;
};

/** Cards that have changed column since the board was opened, so their arrival can be animated. */
function useArrivals(tasks: Task[]) {
    const [seen, setSeen] = useState(tasks);
    const [arrived, setArrived] = useState<Record<string, 'landed' | 'finished'>>({});
    if (tasks !== seen) {
        setSeen(tasks);
        const before = new Map(seen.map((t) => [t._id, t.status]));
        const moved = tasks.filter((t) => before.has(t._id) && before.get(t._id) !== t.status);
        if (moved.length) {
            setArrived({ ...arrived, ...Object.fromEntries(moved.map((t) => [t._id, t.status === 'done' ? 'finished' : 'landed'] as const)) });
        }
    }
    return arrived;
}

export function Board(props: Props) {
    const { tasks, visible, code, onMove, onDragging } = props;
    const [active, setActive] = useState<Task | null>(null);
    const arrived = useArrivals(tasks);
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        // A short press before dragging keeps the page scrollable on phones.
        useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
        useSensor(KeyboardSensor, {
            coordinateGetter: columnKeys(tasks),
            keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
        }),
    );

    const finish = () => {
        setActive(null);
        onDragging(false);
    };

    const start = ({ active }: DragStartEvent) => {
        setActive(tasks.find((t) => t._id === active.id) ?? null);
        onDragging(true);
    };

    const end = ({ active, over }: DragEndEvent) => {
        finish();
        if (!over) return;
        const id = String(active.id);
        const overId = String(over.id);
        const overTask = tasks.find((t) => t._id === overId);
        const status = overTask ? overTask.status : (overId as Status);
        const target = column(tasks, status);
        const from = tasks.find((t) => t._id === id);
        if (!from || id === overId) return;

        let index = overTask ? target.findIndex((t) => t._id === overId) : target.length;
        // Coming from another column, dropping on the lower half of a card goes after it.
        const rect = active.rect.current.translated;
        if (overTask && from.status !== status && rect && rect.top > over.rect.top + over.rect.height / 2) index += 1;
        onMove(id, status, index);
    };

    return (
        <DndContext id="board" sensors={sensors} collisionDetection={closestCorners} onDragStart={start} onDragEnd={end} onDragCancel={finish}>
            <div className="board">
                {STATUSES.map((status) => {
                    const all = column(tasks, status);
                    const shown = visible ? all.filter((t) => visible.has(t._id)) : all;
                    return <Column key={status} status={status} tasks={shown} hidden={all.length - shown.length} arrived={arrived} props={props} />;
                })}
            </div>
            <DragOverlay>{active && <TaskCard task={active} code={`${code}-${active.number}`} className="lifted" />}</DragOverlay>
        </DndContext>
    );
}
