'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { localToday } from '@/lib/dates';
import { dueGroup } from '@/lib/filter';
import { type ProjectSummary, STATUS_LABEL, STATUSES, type Task } from '@/lib/types';

const PRIORITY_COLOR = { high: '#a8321f', medium: '#c48a1f', low: '#3f7a5c' };
const DONE_COLOR = '#b9bcb4';
const LANE_X = 3.2;
const ROW_Z = 2.4;
const SLAB = 0.26;

interface Props {
    projects: ProjectSummary[];
    tasks: Task[];
    onOpen: (projectId: string) => void;
}

/** A flat label lying on the floor. */
function label(text: string, width: number, color: string) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const context = canvas.getContext('2d')!;
    context.font = "600 46px 'Schibsted Grotesk', system-ui, sans-serif";
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    let shown = text;
    while (context.measureText(shown).width > 490 && shown.length > 3) shown = `${shown.slice(0, -2)}…`;
    context.fillText(shown, 256, 48);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, (width * 96) / 512),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true }),
    );
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
}

/**
 * The work as a physical stack: one row per project, one stack per column, one slab
 * per task. Height shows where work is piling up; colour shows priority.
 */
export default function Workload3D({ projects, tasks, onOpen }: Props) {
    const holder = useRef<HTMLDivElement>(null);
    const open = useRef(onOpen);
    const [hovered, setHovered] = useState<Task | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        open.current = onOpen;
    }, [onOpen]);

    useEffect(() => {
        const host = holder.current!;
        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch {
            queueMicrotask(() => setFailed(true));
            return;
        }
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        const canvas = renderer.domElement;
        canvas.className = 'block h-full w-full cursor-pointer';
        canvas.style.touchAction = 'pan-y';
        canvas.setAttribute('aria-hidden', 'true');
        host.appendChild(canvas);

        const scene = new THREE.Scene();
        const stage = new THREE.Group();
        scene.add(stage, new THREE.HemisphereLight('#ffffff', '#8d8f86', 2));
        const sun = new THREE.DirectionalLight('#ffffff', 1.6);
        sun.position.set(5, 10, 6);
        scene.add(sun);
        const camera = new THREE.OrthographicCamera();

        const rows = projects.slice(0, 8);
        const depth = Math.max(1, rows.length) * ROW_Z;
        const geometry = new THREE.BoxGeometry(2.1, SLAB - 0.05, 1.3);
        const edges = new THREE.EdgesGeometry(geometry);
        const edgeMaterial = new THREE.LineBasicMaterial({ color: '#16191f' });
        const slabs: THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>[] = [];
        const today = localToday();
        let tallest = 1;

        rows.forEach((project, row) => {
            const z = row * ROW_Z - depth / 2 + ROW_Z / 2;
            const name = label(project.name, 4.4, '#16191f');
            name.position.set(-LANE_X - 3.6, 0.01, z);
            const mark = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.3), new THREE.MeshBasicMaterial({ color: project.color }));
            mark.position.set(-LANE_X - 1.3, 0.03, z);
            stage.add(name, mark);
            STATUSES.forEach((status, lane) => {
                const stack = tasks.filter((t) => t.project === project._id && t.status === status);
                tallest = Math.max(tallest, stack.length);
                const plate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 1.6), new THREE.MeshLambertMaterial({ color: '#dfe1da' }));
                plate.position.set((lane - 1) * LANE_X, 0, z);
                stage.add(plate);
                stack.slice(0, 20).forEach((task, level) => {
                    const material = new THREE.MeshLambertMaterial({ color: status === 'done' ? DONE_COLOR : PRIORITY_COLOR[task.priority] });
                    const slab = new THREE.Mesh(geometry, material);
                    slab.position.set((lane - 1) * LANE_X, 0.02 + level * SLAB + SLAB / 2, z);
                    slab.userData = { task, rest: slab.position.y };
                    // Overdue work gets a dark outline so it is not marked by colour alone.
                    if (status !== 'done' && dueGroup(task.dueDate, today) === 'Overdue') slab.add(new THREE.LineSegments(edges, edgeMaterial));
                    slabs.push(slab);
                    stage.add(slab);
                });
            });
        });
        STATUSES.forEach((status, lane) => {
            const name = label(STATUS_LABEL[status], 3.8, '#565d68');
            name.position.set((lane - 1) * LANE_X, 0.01, depth / 2 + 0.5);
            stage.add(name);
        });

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let angle = 0.18;
        let visible = true;
        let frame: number | null = null;
        let started: number | null = null;

        const place = () => {
            const centre = new THREE.Vector3(-1.7, tallest * SLAB * 0.4, 0.4);
            camera.position.set(Math.sin(angle) * 16, 18, Math.cos(angle) * 20).add(centre);
            camera.lookAt(centre);
        };
        const render = (time: number) => {
            frame = null;
            if (!visible) return;
            // Slabs settle into place once, when the board first appears.
            started ??= time;
            const progress = reduced ? 1 : Math.min(1, (time - started) / 700);
            const eased = 1 - (1 - progress) ** 3;
            slabs.forEach((s) => (s.position.y = (s.userData.rest as number) + (1 - eased) * 2.5));
            place();
            renderer.render(scene, camera);
            if (progress < 1) request();
        };
        const request = () => {
            if (frame === null) frame = requestAnimationFrame(render);
        };

        const resize = () => {
            const { width, height } = host.getBoundingClientRect();
            if (!width || !height) return;
            renderer.setSize(width, height, false);
            const aspect = width / height;
            const wide = 13.6;
            const tall = depth * 0.75 + tallest * SLAB + 1.4;
            const half = Math.max(wide / 2, (tall / 2) * aspect);
            camera.left = -half;
            camera.right = half;
            camera.top = half / aspect;
            camera.bottom = -half / aspect;
            camera.near = 0.1;
            camera.far = 100;
            camera.updateProjectionMatrix();
            request();
        };
        const sizes = new ResizeObserver(resize);
        sizes.observe(host);
        const sight = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) request();
        });
        sight.observe(host);

        const ray = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        let lifted: (typeof slabs)[number] | null = null;
        let drag: { x: number; moved: boolean } | null = null;
        const pick = (event: PointerEvent) => {
            const box = canvas.getBoundingClientRect();
            pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
            ray.setFromCamera(pointer, camera);
            return (ray.intersectObjects(slabs, false)[0]?.object ?? null) as typeof lifted;
        };
        const hover = (slab: typeof lifted) => {
            if (slab === lifted) return;
            lifted?.material.emissive.set('#000000');
            lifted = slab;
            lifted?.material.emissive.set('#444444');
            setHovered(slab ? (slab.userData.task as Task) : null);
            request();
        };
        const down = (e: PointerEvent) => (drag = { x: e.clientX, moved: false });
        const move = (e: PointerEvent) => {
            if (drag && Math.abs(e.clientX - drag.x) > 4) drag.moved = true;
            if (drag?.moved) {
                angle = Math.max(-0.9, Math.min(0.9, angle - (e.clientX - drag.x) * 0.006));
                drag.x = e.clientX;
                request();
            } else hover(pick(e));
        };
        const up = (e: PointerEvent) => {
            const slab = drag && !drag.moved ? pick(e) : null;
            drag = null;
            if (slab) open.current((slab.userData.task as Task).project);
        };
        const leave = () => {
            drag = null;
            hover(null);
        };
        canvas.addEventListener('pointerdown', down);
        canvas.addEventListener('pointermove', move);
        canvas.addEventListener('pointerup', up);
        canvas.addEventListener('pointerleave', leave);
        canvas.addEventListener('pointercancel', leave);
        void document.fonts?.ready.then(request);
        resize();

        return () => {
            if (frame !== null) cancelAnimationFrame(frame);
            sizes.disconnect();
            sight.disconnect();
            scene.traverse((object) => {
                const mesh = object as THREE.Mesh;
                mesh.geometry?.dispose();
                const material = mesh.material as THREE.MeshBasicMaterial | undefined;
                material?.map?.dispose();
                material?.dispose();
            });
            renderer.dispose();
            canvas.remove();
        };
    }, [projects, tasks]);

    if (failed) {
        return <p className="p-6 text-sm text-muted">This browser cannot draw 3D graphics. The project list below has the same numbers.</p>;
    }

    return (
        <figure>
            <div ref={holder} className="h-64 w-full sm:h-80" />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-muted">
                <span aria-live="polite">
                    {hovered
                        ? `${hovered.title} · ${STATUS_LABEL[hovered.status]} · ${hovered.priority} priority`
                        : 'One slab per task. Point at one to read it, click to open its board, drag to turn.'}
                </span>
                <span className="flex flex-wrap gap-3">
                    {Object.entries(PRIORITY_COLOR).map(([name, color]) => (
                        <span key={name} className="flex items-center gap-1.5">
                            <i className="h-2.5 w-2.5" style={{ background: color }} /> {name}
                        </span>
                    ))}
                    <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5" style={{ background: DONE_COLOR }} /> done</span>
                    <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 border border-ink" /> outlined: overdue</span>
                </span>
            </figcaption>
        </figure>
    );
}
