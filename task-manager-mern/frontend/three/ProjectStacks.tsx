'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useTheme } from '@/components/ui';
import { column } from '@/lib/board';
import { PRIORITY_COLOR } from '@/lib/colors';
import { formatDue, localToday } from '@/lib/dates';
import { STATUS_LABEL, STATUSES, type Task } from '@/lib/types';
import { createStage, drawn, easeOut, fit, pins, uiFont } from './stage';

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
    // The scene is only rebuilt when something it draws has changed.
    const drawnKey = tasks.map((t) => [t._id, t.status, t.order, t.priority, t.dueDate, t.title].join(':')).join('|');

    useEffect(() => {
        open.current = onOpen;
        latest.current = tasks;
    }, [onOpen, tasks]);

    useEffect(() => {
        const host = holder.current!;
        const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
        const today = localToday();
        const list = latest.current;
        const stacks = STATUSES.map((status) => column(list, status));
        const tallest = Math.max(3, ...stacks.map((s) => Math.min(MOST, s.length)));
        const narrow = host.clientWidth < 600;
        // On a phone each card is a chunky block carrying its short code, big enough to tap.
        const high = narrow ? 1.05 : 0.56;
        const step = high + 0.08;
        const height = tallest * step;
        const cards: Card[] = [];
        const labels = pins(host);
        let distance = 20;
        let turn = 0.12;

        const stage = createStage({
            host,
            camera,
            onResize(width, tall) {
                camera.aspect = width / tall;
                const slope = Math.tan(THREE.MathUtils.degToRad(15));
                distance = Math.max(5.85 / slope / camera.aspect, (height / 2 + 1.5) / slope) + 1;
                camera.updateProjectionMatrix();
            },
            onFrame(time) {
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
                const swing = stage.reduced ? 0 : (1 - easeOut(time / 1.4)) * 0.45;
                const yaw = turn + swing;
                const middle = height / 2;
                camera.position.set(Math.sin(yaw) * distance, middle + distance * 0.24, Math.cos(yaw) * distance);
                camera.lookAt(0, middle - 0.1, 0);
                labels.place(camera);
                return moving || (!stage.reduced && time < 1.4);
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }

        const body = new RoundedBoxGeometry(WIDE, high, 1.1, 3, 0.07);
        const face = new THREE.PlaneGeometry(WIDE - 0.3, high - 0.08);
        const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(WIDE + 0.04, high + 0.04, 1.14));
        const paper = theme === 'dark' ? '#22252c' : '#ffffff';
        const ink = theme === 'dark' ? '#ecebe5' : '#16181d';
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.14 }));
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.06;
        floor.receiveShadow = true;
        stage.scene.add(floor);

        const known = places.current;
        const next: typeof known = new Map();
        stacks.forEach((stack, lane) => {
            const x = (lane - 1.5) * LANE;
            const shown = stack.slice(0, MOST);
            const plate = new THREE.Mesh(new THREE.BoxGeometry(WIDE + 0.15, 0.08, 1.4), new THREE.MeshLambertMaterial({ color: theme === 'dark' ? '#3a3d44' : '#dcdad2' }));
            plate.position.set(x, -0.02, 0);
            plate.receiveShadow = true;
            stage.scene.add(plate);
            labels.add(`${STATUS_LABEL[STATUSES[lane]]} ${stack.length}`, new THREE.Vector3(x, -0.55, 0.75), 'lane-pin');
            if (stack.length > MOST) labels.add(`+${stack.length - MOST} more`, new THREE.Vector3(x, shown.length * step + 0.35, 0.5));

            shown.forEach((task, index) => {
                const level = shown.length - 1 - index;
                const color = colorOf(task, mode, today);
                const mesh = new THREE.Mesh(body, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
                const size = narrow ? 256 : 512;
                const map = drawn(size, 108, (c) => {
                    c.fillStyle = paper;
                    c.fillRect(0, 0, size, 108);
                    c.fillStyle = ink;
                    c.textBaseline = 'middle';
                    if (narrow) {
                        c.font = uiFont(64, 700);
                        c.textAlign = 'center';
                        c.fillText(fit(c, `${code}-${task.number}`, 240), 128, 58);
                    } else {
                        c.font = uiFont(42);
                        c.fillText(fit(c, task.title, 476), 20, 57);
                    }
                });
                const front = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map }));
                front.position.set(0.1, 0, 0.556);
                mesh.add(front);
                // Overdue work gets an outline so it is not marked by colour alone.
                if (task.status !== 'done' && task.dueDate && task.dueDate < today) {
                    mesh.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: ink })));
                }
                mesh.castShadow = true;
                mesh.userData.task = task;

                const to = new THREE.Vector3(x, 0.06 + high / 2 + level * step, 0);
                const before = known.get(task._id);
                const from = before ? before.at.clone() : to.clone().setY(to.y + 3);
                const done = task.status === 'done';
                mesh.position.copy(from);
                cards.push({ mesh, task, from, to, delay: before || known.size ? 0 : lane * 0.08 + level * 0.04, flip: Boolean(before && done && !before.done) });
                next.set(task._id, { at: from.clone(), done });
                stage.scene.add(mesh);
            });
        });
        places.current = next;

        const meshes = cards.map((c) => c.mesh);
        let lifted: Card | null = null;
        let drag: { x: number; moved: boolean } | null = null;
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
        const down = (e: PointerEvent) => (drag = { x: e.clientX, moved: false });
        const move = (e: PointerEvent) => {
            if (drag && Math.abs(e.clientX - drag.x) > 6) drag.moved = true;
            if (drag?.moved) {
                turn = Math.max(-0.6, Math.min(0.6, turn - (e.clientX - drag.x) * 0.005));
                drag.x = e.clientX;
                stage.request();
            } else if (e.pointerType === 'mouse') lift(at(e));
        };
        const up = (e: PointerEvent) => {
            const card = drag && !drag.moved ? at(e) : null;
            drag = null;
            if (!card) return;
            // A finger cannot point before it presses, and small cards are easy to miss: ask first.
            if (e.pointerType === 'mouse') open.current(card.task);
            else {
                lift(card);
                setPicked(card.task._id);
            }
        };
        const leave = (e: PointerEvent) => {
            drag = null;
            if (e.pointerType === 'mouse') lift(null);
        };
        stage.canvas.addEventListener('pointerdown', down);
        stage.canvas.addEventListener('pointermove', move);
        stage.canvas.addEventListener('pointerup', up);
        stage.canvas.addEventListener('pointerleave', leave);
        stage.canvas.addEventListener('pointercancel', leave);
        return () => {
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
                    <div ref={holder} className="scene-canvas tall" />
                    <figcaption>
                        {chosen ? (
                            <span className="picked" aria-live="polite">
                                {describe(chosen, code)}
                                <button className="btn primary" onClick={() => onOpen(chosen)}>Open task</button>
                            </span>
                        ) : (
                            <span aria-live="polite">{hover ? describe(hover, code) : 'Pick a card to open the task. Drag sideways to turn.'}</span>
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
