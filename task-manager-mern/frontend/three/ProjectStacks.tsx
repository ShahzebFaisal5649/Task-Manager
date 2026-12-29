'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useTheme } from '@/components/ui';
import { column } from '@/lib/board';
import { PRIORITY_COLOR } from '@/lib/colors';
import { formatDue, localToday } from '@/lib/dates';
import { STATUS_LABEL, STATUSES, type Task } from '@/lib/types';
import { cardStock, createStage, drawn, easeOut, fit, fitDistance, gestures, mat, pins, scatter, tabletop, uiFont } from './stage';

const LANE = 2.85;
const WIDE = 2.6;
/** Taller stacks than this are cut off and counted; the list under the view has every task. */
const MOST = 12;
const DONE = '#8fa393';
const DUE = { late: '#b4371f', today: '#c98a16', coming: '#2443b8', none: '#8a8d86' };

type Mode = 'priority' | 'due';

const colorOf = (task: Task, mode: Mode, today: string) => {
    if (task.status === 'done') return DONE;
    if (mode === 'priority') return PRIORITY_COLOR[task.priority];
    if (!task.dueDate) return DUE.none;
    return task.dueDate < today ? DUE.late : task.dueDate === today ? DUE.today : DUE.coming;
};

const describe = (task: Task, code: string) =>
    [`${code}-${task.number} ${task.title}`, STATUS_LABEL[task.status], `${task.priority} priority`, task.dueDate ? `due ${formatDue(task.dueDate)}` : 'no date'].join(' · ');

interface Card {
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    task: Task;
    from: THREE.Vector3;
    to: THREE.Vector3;
    delay: number;
    /** Set when the card has just been finished: it turns over once on the way. */
    flip: boolean;
}

/**
 * One project as four stacks of cards, one stack per column, top card first. Cards fly
 * to their new stack when a task moves, whether it was moved here or by a teammate.
 */
export default function ProjectStacks({ tasks, code, onOpen }: { tasks: Task[]; code: string; onOpen: (task: Task) => void }) {
    const holder = useRef<HTMLDivElement>(null);
    const open = useRef(onOpen);
    const latest = useRef(tasks);
    /** Where every card was last time, so a change can be shown as movement. */
    const places = useRef(new Map<string, { at: THREE.Vector3; done: boolean }>());
    const theme = useTheme();
    const [mode, setMode] = useState<Mode>('priority');
    const [hover, setHover] = useState<Task | null>(null);
    const [picked, setPicked] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    /** On a phone one column is shown at a time, so its titles can be read. */
    const [lane, setLane] = useState(0);
    const focus = useRef(lane);
    const redraw = useRef<() => void>(undefined);
    useEffect(() => {
        focus.current = lane;
        redraw.current?.();
    }, [lane]);
    // The scene is only rebuilt when something it draws has changed.
    const drawnKey = tasks.map((t) => [t._id, t.status, t.order, t.priority, t.dueDate, t.title].join(':')).join('|');

    useEffect(() => {
        open.current = onOpen;
        latest.current = tasks;
    }, [onOpen, tasks]);

    useEffect(() => {
        const host = holder.current!;
        const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
        const today = localToday();
        const list = latest.current;
        const stacks = STATUSES.map((status) => column(list, status));
        const tallest = Math.max(3, ...stacks.map((s) => Math.min(MOST, s.length)));
        const narrow = host.clientWidth < 600;
        const high = 0.56;
        const step = high + 0.05;
        const height = tallest * step;
        const laneX = (i: number) => (i - 1.5) * LANE;
        const cards: Card[] = [];
        const labels = pins(host);
        const target = new THREE.Vector3(narrow ? laneX(focus.current) : 0, height / 2, 0);
        const towards = new THREE.Vector3();
        const bounds = new THREE.Box3();
        let turn = narrow ? 0.05 : 0.1;

        const stage = createStage({
            host,
            camera,
            onFrame(time, delta) {
                if (!stage) return false;
                let moving = false;
                for (const card of cards) {
                    const t = stage.reduced ? 1 : Math.min(1, Math.max(0, (time - card.delay) / 0.85));
                    if (t < 1) moving = true;
                    const e = easeOut(t);
                    const travel = Math.min(1, card.from.distanceTo(card.to) / LANE);
                    card.mesh.position.lerpVectors(card.from, card.to, e);
                    card.mesh.position.y += Math.sin(Math.PI * e) * travel * 1.4;
                    card.mesh.position.z += Math.sin(Math.PI * e) * travel * 1.2;
                    card.mesh.rotation.x = card.flip ? e * Math.PI * 2 : 0;
                    places.current.get(card.task._id)?.at.copy(card.mesh.position);
                }
                const aim = narrow ? laneX(focus.current) : 0;
                const gap = aim - target.x;
                target.x = stage.reduced || Math.abs(gap) < 0.01 ? aim : target.x + gap * Math.min(1, delta * 9);
                if (Math.abs(aim - target.x) > 0.001) moving = true;
                const half = narrow ? WIDE / 2 + 0.22 : 2 * LANE + 0.3;
                bounds.min.set(target.x - half, -0.5, -0.7);
                bounds.max.set(target.x + half, height + 0.25, 1.35);
                const swing = stage.reduced ? 0 : (1 - easeOut(time / 1.4)) * 0.4;
                towards.set(Math.sin(turn + swing), narrow ? 0.2 : 0.3, Math.cos(turn + swing)).normalize();
                camera.position.copy(target).addScaledVector(towards, fitDistance(camera, towards, bounds, target));
                camera.lookAt(target);
                labels.place(camera);
                return moving || (!stage.reduced && time < 1.4);
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }
        redraw.current = stage.request;

        const dark = theme === 'dark';
        const body = new RoundedBoxGeometry(WIDE, high, 1.1, 3, 0.06);
        const face = new THREE.PlaneGeometry(WIDE - 0.26, high - 0.08);
        const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(WIDE + 0.04, high + 0.04, 1.14));
        const paper = dark ? '#2a2f2b' : '#fbf8f0';
        const ink = dark ? '#f1eee6' : '#1c211e';
        const table = tabletop(4 * LANE + 0.5, 2.5, dark);
        table.position.z = 0.25;
        stage.scene.add(table);

        const known = places.current;
        const next: typeof known = new Map();
        const random = scatter(3);
        stacks.forEach((stack, index) => {
            const x = laneX(index);
            const shown = stack.slice(0, MOST);
            const pad = mat(WIDE + 0.14, 1.4, dark ? '#2f332f' : '#e8e0cf');
            pad.position.x = x;
            stage.scene.add(pad);
            // On a phone the buttons above already name the columns.
            if (!narrow) labels.add(`${STATUS_LABEL[STATUSES[index]]} ${stack.length}`, new THREE.Vector3(x, -0.25, 1.5), 'lane-pin');
            if (stack.length > MOST) labels.add(`+${stack.length - MOST} more`, new THREE.Vector3(x, shown.length * step + 0.4, 0.5), 'count-pin');

            shown.forEach((task, position) => {
                const level = shown.length - 1 - position;
                const mesh = new THREE.Mesh(body, cardStock(colorOf(task, mode, today)));
                const map = drawn(640, 132, (c) => {
                    c.fillStyle = paper;
                    c.fillRect(0, 0, 640, 132);
                    c.fillStyle = ink;
                    c.textBaseline = 'middle';
                    c.font = uiFont(52);
                    c.fillText(fit(c, task.title, 600), 22, 70);
                });
                const front = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map, roughness: 0.85 }));
                front.position.set(0.09, 0, 0.556);
                front.receiveShadow = true;
                mesh.add(front);
                // Overdue work gets an outline so it is not marked by colour alone.
                if (task.status !== 'done' && task.dueDate && task.dueDate < today) {
                    mesh.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: ink })));
                }
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                mesh.rotation.y = (random() - 0.5) * 0.03;

                const to = new THREE.Vector3(x + (random() - 0.5) * 0.05, 0.08 + high / 2 + level * step, 0);
                const before = known.get(task._id);
                const from = before ? before.at.clone() : to.clone().setY(to.y + 3);
                const done = task.status === 'done';
                mesh.position.copy(from);
                cards.push({ mesh, task, from, to, delay: before || known.size ? 0 : index * 0.08 + level * 0.04, flip: Boolean(before && done && !before.done) });
                next.set(task._id, { at: from.clone(), done });
                stage.scene.add(mesh);
            });
        });
        places.current = next;

        const meshes = cards.map((c) => c.mesh);
        let lifted: Card | null = null;
        const at = (e: PointerEvent) => {
            const hit = stage.pick(e, camera, meshes);
            return cards.find((c) => c.mesh === hit) ?? null;
        };
        const lift = (card: Card | null) => {
            if (card === lifted) return;
            lifted?.mesh.scale.setScalar(1);
            lifted?.mesh.material.emissive.set('#000000');
            lifted = card;
            lifted?.mesh.scale.setScalar(1.06);
            lifted?.mesh.material.emissive.set('#333333');
            stage.canvas.style.cursor = card ? 'pointer' : 'grab';
            setHover(card ? card.task : null);
            stage.request();
        };
        gestures(stage.canvas, {
            tap: (e) => {
                const card = at(e);
                if (!card) return;
                // A finger cannot point before it presses: show which card it is first.
                if (e.pointerType === 'mouse') open.current(card.task);
                else {
                    lift(card);
                    setPicked(card.task._id);
                }
            },
            drag: (pixels) => {
                if (narrow) return;
                turn = Math.max(-0.5, Math.min(0.5, turn - pixels * 0.004));
                stage.request();
            },
            release: (pixels) => {
                if (narrow && Math.abs(pixels) > 40) setLane((n) => Math.max(0, Math.min(STATUSES.length - 1, n - Math.sign(pixels))));
            },
            hover: (e) => lift(e ? at(e) : null),
        });
        return () => {
            redraw.current = undefined;
            labels.remove();
            stage.dispose();
        };
    }, [drawnKey, code, mode, theme]);

    const chosen = tasks.find((t) => t._id === picked);
    const legend: [string, string][] =
        mode === 'priority'
            ? [...Object.entries(PRIORITY_COLOR).reverse(), ['done', DONE]]
            : [['overdue', DUE.late], ['today', DUE.today], ['coming', DUE.coming], ['no date', DUE.none], ['done', DONE]];

    return (
        <section className="panel flush" aria-label="Project in 3D">
            <div className="scene-head">
                <p className="muted small">One card per task, stacked as on the board. Outlined cards are overdue.</p>
                <div role="group" aria-label="Colour cards by" className="tabs">
                    <button aria-pressed={mode === 'priority'} onClick={() => setMode('priority')}>Priority</button>
                    <button aria-pressed={mode === 'due'} onClick={() => setMode('due')}>Deadline</button>
                </div>
            </div>
            {failed ? (
                <p className="muted pad">This browser cannot draw 3D graphics. Every task is listed below.</p>
            ) : (
                <figure className="scene">
                    <div role="group" aria-label="Column shown" className="segmented lane-picker">
                        {STATUSES.map((status, i) => (
                            <button key={status} aria-pressed={lane === i} onClick={() => setLane(i)}>{STATUS_LABEL[status]} <b>{column(tasks, status).length}</b></button>
                        ))}
                    </div>
                    <div ref={holder} className="scene-canvas tall" />
                    <figcaption>
                        {chosen ? (
                            <span className="picked" aria-live="polite">
                                {describe(chosen, code)}
                                <button className="btn primary" onClick={() => onOpen(chosen)}>Open task</button>
                            </span>
                        ) : (
                            <span aria-live="polite">{hover ? describe(hover, code) : 'Pick a card to open the task. Drag sideways to look around.'}</span>
                        )}
                        <span className="legend">
                            {legend.map(([name, color]) => <span key={name}><i style={{ background: color }} />{name}</span>)}
                        </span>
                    </figcaption>
                </figure>
            )}
            <details className="scene-list" open={failed || undefined}>
                <summary>List these tasks</summary>
                <div>
                    {STATUSES.map((status) => (
                        <div key={status}>
                            <h3>{STATUS_LABEL[status]} ({column(tasks, status).length})</h3>
                            <ul>
                                {column(tasks, status).map((t) => (
                                    <li key={t._id}><button onClick={() => onOpen(t)}>{code}-{t.number} {t.title}</button></li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </details>
        </section>
    );
}
