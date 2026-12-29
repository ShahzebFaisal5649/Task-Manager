'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PRIORITY_COLOR } from '@/lib/colors';
import { localToday } from '@/lib/dates';
import { dueGroup } from '@/lib/filter';
import { type Project, STATUS_LABEL, STATUSES, type Task } from '@/lib/types';
import { useTheme } from '@/components/ui';
import { cardStock, createStage, easeOut, fitDistance, gestures, mat, pins, tabletop } from './stage';

const DONE_COLOR = '#aeb1a8';
const SLAB = 0.26;

/**
 * The work as a physical stack: one row per project, one stack per column, one slab
 * per task. Height shows where work is piling up; colour shows priority.
 */
export default function Workload({ projects, tasks, onOpen }: { projects: Project[]; tasks: Task[]; onOpen: (task: Task) => void }) {
    const holder = useRef<HTMLDivElement>(null);
    const open = useRef(onOpen);
    const theme = useTheme();
    const [hovered, setHovered] = useState<Task | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        open.current = onOpen;
    }, [onOpen]);

    useEffect(() => {
        const host = holder.current!;
        const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
        const narrow = host.clientWidth < 600;
        const rows = projects.slice(0, 8);
        const rowDepth = narrow ? 3.1 : 2.1;
        const depth = Math.max(1, rows.length) * rowDepth;
        const laneWidth = narrow ? 1.95 : 2.5;
        const nameSpace = narrow ? 0 : 3.6;
        const left = -2 * laneWidth - nameSpace - 0.3;
        const right = 2 * laneWidth + 0.3;
        const laneX = (lane: number) => (lane - 1.5) * laneWidth;
        const slabs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
        const labels = pins(host);
        let tallest = 1;
        let angle = 0.14;
        const target = new THREE.Vector3();
        const towards = new THREE.Vector3();
        const bounds = new THREE.Box3();

        const stage = createStage({
            host,
            camera,
            onFrame(time) {
                if (!stage) return false;
                let landed = 0;
                slabs.forEach((s, i) => {
                    const t = stage.reduced ? 1 : easeOut((time - i * 0.018) / 0.7);
                    s.position.y = (s.userData.rest as number) + (1 - t) * 3;
                    s.visible = t > 0;
                    if (t >= 1) landed += 1;
                });
                const swing = stage.reduced ? 0 : (1 - easeOut(time / 1.6)) * 0.45;
                // Looking further down on a phone keeps the rows apart.
                towards.set(Math.sin(angle + swing) * (narrow ? 0.4 : 0.66), narrow ? 1.1 : 0.78, Math.cos(angle + swing) * (narrow ? 0.55 : 0.66)).normalize();
                camera.position.copy(target).addScaledVector(towards, fitDistance(camera, towards, bounds, target) * 1.03);
                camera.lookAt(target);
                labels.place(camera);
                return landed < slabs.length || (!stage.reduced && time < 1.6);
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }

        const dark = theme === 'dark';
        const geometry = new RoundedBoxGeometry(1.6, SLAB - 0.04, 1.1, 2, 0.05);
        const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.62, SLAB - 0.02, 1.12));
        const today = localToday();

        rows.forEach((project, row) => {
            const z = row * rowDepth - depth / 2 + rowDepth / 2 + (narrow ? 0.25 : 0);
            const tag = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.16, 1.2, 2, 0.04), cardStock(project.color));
            tag.position.set(laneX(0) - 1.15, 0.08, z);
            tag.castShadow = true;
            stage.scene.add(tag);
            labels.add(
                project.name,
                narrow ? new THREE.Vector3(laneX(0) - 1, 0.1, z - 1.2) : new THREE.Vector3(left + 0.2, 0.1, z),
                'row-pin',
                'left',
            );
            STATUSES.forEach((status, lane) => {
                const x = laneX(lane);
                const stack = tasks.filter((t) => t.project === project._id && t.status === status);
                tallest = Math.max(tallest, Math.min(16, stack.length));
                const pad = mat(1.85, 1.34, dark ? '#2f332f' : '#e8e0cf');
                pad.position.x = x;
                pad.position.z = z;
                stage.scene.add(pad);
                stack.slice(0, 16).forEach((task, level) => {
                    const slab = new THREE.Mesh(geometry, cardStock(status === 'done' ? DONE_COLOR : PRIORITY_COLOR[task.priority]));
                    slab.position.set(x, 0.07 + level * SLAB + SLAB / 2, z);
                    slab.castShadow = true;
                    slab.receiveShadow = true;
                    slab.userData = { task, rest: slab.position.y };
                    // Overdue work gets an outline so it is not marked by colour alone.
                    if (status !== 'done' && dueGroup(task.dueDate, today) === 'Overdue') {
                        slab.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: dark ? '#f4f0e6' : '#1c211e' })));
                    }
                    slabs.push(slab);
                    stage.scene.add(slab);
                });
            });
        });
        const front = depth / 2 + (narrow ? 0.75 : 0.55);
        STATUSES.forEach((status, lane) => {
            labels.add(narrow && status === 'in-progress' ? 'Doing' : narrow && status === 'review' ? 'Review' : STATUS_LABEL[status], new THREE.Vector3(laneX(lane), 0.1, front), 'lane-pin');
        });
        const table = tabletop(right - left, depth + 1.5, dark);
        table.position.x = (left + right) / 2;
        table.position.z = 0.25;
        stage.scene.add(table);
        bounds.set(new THREE.Vector3(left, -0.5, 0.25 - depth / 2 - 0.75), new THREE.Vector3(right, tallest * SLAB, 0.25 + depth / 2 + 0.75));
        bounds.getCenter(target);

        let lifted: (typeof slabs)[number] | null = null;
        const at = (e: PointerEvent) => stage.pick(e, camera, slabs) as typeof lifted;
        const hover = (slab: typeof lifted) => {
            if (slab === lifted) return;
            lifted?.material.emissive.set('#000000');
            lifted = slab;
            lifted?.material.emissive.set('#3a3a3a');
            stage.canvas.style.cursor = slab ? 'pointer' : 'grab';
            setHovered(slab ? (slab.userData.task as Task) : null);
            stage.request();
        };
        gestures(stage.canvas, {
            tap: (e) => {
                const slab = at(e);
                if (slab) open.current(slab.userData.task as Task);
            },
            drag: (pixels) => {
                angle = Math.max(-0.7, Math.min(0.7, angle - pixels * 0.005));
                stage.request();
            },
            hover: (e) => hover(e ? at(e) : null),
        });
        return () => {
            labels.remove();
            stage.dispose();
        };
    }, [projects, tasks, theme]);

    if (failed) return <p className="muted pad">This browser cannot draw 3D graphics. The project list below has the same numbers.</p>;

    return (
        <figure className="scene">
            <div ref={holder} className="scene-canvas deep" />
            <figcaption>
                <span aria-live="polite">
                    {hovered
                        ? `${hovered.title} · ${STATUS_LABEL[hovered.status]} · ${hovered.priority} priority`
                        : 'One slab per task. Point to read it, click to open it, drag to turn.'}
                </span>
                <span className="legend">
                    {Object.entries(PRIORITY_COLOR).map(([name, color]) => (
                        <span key={name}><i style={{ background: color }} />{name}</span>
                    ))}
                    <span><i style={{ background: DONE_COLOR }} />done</span>
                    <span><i className="outline" />overdue</span>
                </span>
            </figcaption>
        </figure>
    );
}
