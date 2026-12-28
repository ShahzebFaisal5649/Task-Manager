'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PRIORITY_COLOR } from '@/lib/colors';
import { localToday } from '@/lib/dates';
import { dueGroup } from '@/lib/filter';
import { type Project, STATUS_LABEL, STATUSES, type Task } from '@/lib/types';
import { useTheme } from '@/components/ui';
import { createStage, easeOut, floorLabel } from './stage';

const DONE_COLOR = '#aeb1a8';
const LANE_X = 2.6;
const ROW_Z = 2.2;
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
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
        const rows = projects.slice(0, 8);
        const depth = Math.max(1, rows.length) * ROW_Z;
        const ink = theme === 'dark' ? '#e9e7e0' : '#16181d';
        const slabs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
        let tallest = 1;
        let angle = 0.16;
        let landed = 0;

        const stage = createStage({
            host,
            camera,
            onResize(width, height) {
                const aspect = width / height;
                const half = Math.max(7.7, ((depth * 0.7 + tallest * SLAB + 1) / 2) * aspect);
                camera.left = -half;
                camera.right = half;
                camera.top = half / aspect;
                camera.bottom = -half / aspect;
                camera.updateProjectionMatrix();
            },
            onFrame(time) {
                if (!stage) return false;
                landed = 0;
                slabs.forEach((s, i) => {
                    const t = stage.reduced ? 1 : easeOut((time - i * 0.018) / 0.7);
                    s.position.y = (s.userData.rest as number) + (1 - t) * 3;
                    s.visible = t > 0;
                    if (t >= 1) landed += 1;
                });
                const swing = stage.reduced ? 0 : (1 - easeOut(time / 1.6)) * 0.5;
                const centre = new THREE.Vector3(-1.5, tallest * SLAB * 0.4, 0.3);
                camera.position.set(Math.sin(angle + swing) * 16, 17, Math.cos(angle + swing) * 20).add(centre);
                camera.lookAt(centre);
                return landed < slabs.length || (!stage.reduced && time < 1.6);
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }

        const geometry = new RoundedBoxGeometry(1.8, SLAB - 0.04, 1.2, 2, 0.05);
        const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.82, SLAB - 0.02, 1.22));
        const today = localToday();
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.14 }));
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.03;
        floor.receiveShadow = true;
        stage.scene.add(floor);

        rows.forEach((project, row) => {
            const z = row * ROW_Z - depth / 2 + ROW_Z / 2;
            const name = floorLabel(project.name, 4.2, ink);
            name.position.set(-6.4, 0.01, z);
            const mark = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 1.2), new THREE.MeshLambertMaterial({ color: project.color }));
            mark.position.set(-4.1, 0.04, z);
            stage.scene.add(name, mark);
            STATUSES.forEach((status, lane) => {
                const x = (lane - 1.3) * LANE_X;
                const stack = tasks.filter((t) => t.project === project._id && t.status === status);
                tallest = Math.max(tallest, Math.min(16, stack.length));
                const plate = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 1.5), new THREE.MeshLambertMaterial({ color: theme === 'dark' ? '#3a3d44' : '#dcdad2' }));
                plate.position.set(x, 0, z);
                plate.receiveShadow = true;
                stage.scene.add(plate);
                stack.slice(0, 16).forEach((task, level) => {
                    const slab = new THREE.Mesh(
                        geometry,
                        new THREE.MeshStandardMaterial({ color: status === 'done' ? DONE_COLOR : PRIORITY_COLOR[task.priority], roughness: 0.55 }),
                    );
                    slab.position.set(x, 0.02 + level * SLAB + SLAB / 2, z);
                    slab.castShadow = true;
                    slab.userData = { task, rest: slab.position.y };
                    // Overdue work gets an outline so it is not marked by colour alone.
                    if (status !== 'done' && dueGroup(task.dueDate, today) === 'Overdue') {
                        slab.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: ink })));
                    }
                    slabs.push(slab);
                    stage.scene.add(slab);
                });
            });
        });
        STATUSES.forEach((status, lane) => {
            const name = floorLabel(STATUS_LABEL[status], 2.6, theme === 'dark' ? '#a8aaa4' : '#565a62');
            name.position.set((lane - 1.3) * LANE_X, 0.01, depth / 2 + 0.45);
            stage.scene.add(name);
        });

        let lifted: (typeof slabs)[number] | null = null;
        let drag: { x: number; moved: boolean } | null = null;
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
        const down = (e: PointerEvent) => (drag = { x: e.clientX, moved: false });
        const move = (e: PointerEvent) => {
            if (drag && Math.abs(e.clientX - drag.x) > 4) drag.moved = true;
            if (drag?.moved) {
                angle = Math.max(-0.9, Math.min(0.9, angle - (e.clientX - drag.x) * 0.006));
                drag.x = e.clientX;
                stage.request();
            } else hover(at(e));
        };
        const up = (e: PointerEvent) => {
            const slab = drag && !drag.moved ? at(e) : null;
            drag = null;
            if (slab) open.current(slab.userData.task as Task);
        };
        const leave = () => {
            drag = null;
            hover(null);
        };
        stage.canvas.addEventListener('pointerdown', down);
        stage.canvas.addEventListener('pointermove', move);
        stage.canvas.addEventListener('pointerup', up);
        stage.canvas.addEventListener('pointerleave', leave);
        stage.canvas.addEventListener('pointercancel', leave);
        return () => stage.dispose();
    }, [projects, tasks, theme]);

    if (failed) return <p className="muted pad">This browser cannot draw 3D graphics. The project list below has the same numbers.</p>;

    return (
        <figure className="scene">
            <div ref={holder} className="scene-canvas" />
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
