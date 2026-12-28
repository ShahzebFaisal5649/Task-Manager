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
import { type Status, STATUS_LABEL, STATUSES, type Task } from '@/lib/types';
import { TaskCard } from './TaskCard';

const DOT: Record<Status, string> = { todo: 'bg-muted', 'in-progress': 'bg-accent', done: 'bg-ok' };

interface Props {
    tasks: Task[];
    /** When set, only these tasks are shown; positions are still worked out over the whole column. */
    visible?: Set<string>;
    onMove: (id: string, status: Status, index: number) => void;
    onOpen: (task: Task) => void;
    onDragging: (dragging: boolean) => void;
}

function SortableCard({ task, onOpen }: { task: Task; onOpen: () => void }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task._id });
    return (
        <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}>
            <TaskCard
                task={task}
                onOpen={onOpen}
                {...attributes}
                {...listeners}
                onKeyDown={(e) => {
                    // Enter opens the task; Space picks it up and drops it.
                    if (e.key === 'Enter' && !isDragging) {
                        e.preventDefault(); // or the same key press submits the dialog that opens
                        onOpen();
                    }
                    else listeners?.onKeyDown?.(e);
                }}
                className={isDragging ? 'opacity-30' : ''}
            />
        </li>
    );
}

function Column({ status, tasks, hidden, onOpen }: { status: Status; tasks: Task[]; hidden: number; onOpen: (task: Task) => void }) {
    const { setNodeRef, isOver } = useDroppable({ id: status });
    return (
        <section aria-label={STATUS_LABEL[status]} data-status={status} className="flex flex-col border-t-2 border-ink pt-3">
            <h2 className="mb-3 flex items-center gap-2 px-1 text-sm font-semibold">
                <span className={`h-2.5 w-2.5 ${DOT[status]}`} />
                {STATUS_LABEL[status]}
                <span className="ml-auto text-muted tabular-nums">{tasks.length}</span>
            </h2>
            <SortableContext items={tasks.map((t) => t._id)} strategy={verticalListSortingStrategy}>
                <ul ref={setNodeRef} className={`flex min-h-28 flex-1 flex-col gap-2.5 rounded p-0.5 transition-colors ${isOver ? 'bg-accent/10' : ''}`}>
                    {tasks.map((task) => (
                        <SortableCard key={task._id} task={task} onOpen={() => onOpen(task)} />
                    ))}
                    {tasks.length === 0 && (
                        <li className="rounded border border-dashed border-line p-6 text-center text-xs text-muted">
                            {hidden ? `${hidden} hidden by filters` : 'Drop tasks here'}
                        </li>
                    )}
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

export function Board({ tasks, visible, onMove, onOpen, onDragging }: Props) {
    const [active, setActive] = useState<Task | null>(null);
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
            <div className="grid items-stretch gap-4 md:grid-cols-3">
                {STATUSES.map((status) => {
                    const all = column(tasks, status);
                    const shown = visible ? all.filter((t) => visible.has(t._id)) : all;
                    return <Column key={status} status={status} tasks={shown} hidden={all.length - shown.length} onOpen={onOpen} />;
                })}
            </div>
            <DragOverlay>{active && <TaskCard task={active} className="rotate-1 cursor-grabbing !border-accent shadow-lg" />}</DragOverlay>
        </DndContext>
    );
}
