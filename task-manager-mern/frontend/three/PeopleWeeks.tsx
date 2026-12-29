'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TaskRow } from '@/components/TaskList';
import { useTheme } from '@/components/ui';
import { PRIORITY_COLOR } from '@/lib/colors';
import { localToday } from '@/lib/dates';
import type { Member, ProjectWithTeam, Task } from '@/lib/types';
import { BUCKETS, workload } from '@/lib/workload';
import { createStage, easeOut, pins } from './stage';

const COL = 1.5;
const ROW = 1.5;
const SLICE = 0.34;
const MOST = 10;

type Cell = { person: string; bucket: number };

/** Who is carrying what, and when: a tower for each person and week, one slice per open task. */
export default function PeopleWeeks({ tasks, members, projects }: { tasks: Task[]; members: Member[]; projects: ProjectWithTeam[] }) {
    const holder = useRef<HTMLDivElement>(null);
    const theme = useTheme();
    const [picked, setPicked] = useState<Cell | null>(null);
    const [failed, setFailed] = useState(false);
    const { people, undated } = workload(tasks, localToday());
    const nameOf = (id: string) => (id ? (members.find((m) => m._id === id)?.name ?? 'Former member') : 'Unassigned');

    // Plain strings and numbers, so the scene is only rebuilt when the picture changes.
    const picture = JSON.stringify(people.map(([id, cells]) => [id, nameOf(id), cells.map((cell) => cell.map((t) => t.priority).sort())]));

    useEffect(() => {
        const host = holder.current;
        if (!host) return;
        const rows: [string, string, Task['priority'][][]][] = JSON.parse(picture);
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
        const narrow = host.clientWidth < 600;
        const depth = rows.length * ROW;
        const width = BUCKETS.length * COL;
        const left = narrow ? 1.5 : 3.4;
        const tallest = Math.max(1, ...rows.flatMap(([, , cells]) => cells.map((c) => Math.min(MOST, c.length))));
        const x = (bucket: number) => (bucket - (BUCKETS.length - 1) / 2) * COL;
        const z = (row: number) => (row - (rows.length - 1) / 2) * ROW;
        const towers: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
        const labels = pins(host);
        let angle = 0.14;

        const stage = createStage({
            host,
            camera,
            onResize(w, h) {
                const aspect = w / h;
                const tall = depth * 0.72 + tallest * SLICE * 0.8 + 2.4;
                const half = Math.max((width + left + 0.8) / 2, (tall / 2) * aspect);
                camera.left = -half;
                camera.right = half;
                camera.top = half / aspect;
                camera.bottom = -half / aspect;
                camera.updateProjectionMatrix();
            },
            onFrame(time) {
                if (!stage) return false;
                towers.forEach((tower, i) => {
                    const t = stage.reduced ? 1 : easeOut((time - i * 0.012) / 0.7);
                    tower.position.y = (tower.userData.rest as number) * t;
                    tower.scale.y = Math.max(0.01, t);
                });
                const swing = stage.reduced ? 0 : (1 - easeOut(time / 1.4)) * 0.45;
                const centre = new THREE.Vector3(-left / 2, tallest * SLICE * 0.35, 0.35);
                camera.position.set(Math.sin(angle + swing) * 18, 19, Math.cos(angle + swing) * 22).add(centre);
                camera.lookAt(centre);
                labels.place(camera);
                return !stage.reduced && time < 1.6;
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }

        const slice = new RoundedBoxGeometry(1, SLICE - 0.05, 0.9, 2, 0.05);
        const tile = new THREE.BoxGeometry(COL - 0.12, 0.06, ROW - 0.16);
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.14 }));
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.05;
        floor.receiveShadow = true;
        stage.scene.add(floor);
        const tiles: THREE.Mesh[] = [];

        rows.forEach(([person, name, cells], row) => {
            const initials = name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
            labels.add(narrow ? (person ? initials : '?') : name.length > 18 ? `${name.slice(0, 17)}…` : name, new THREE.Vector3(x(0) - COL / 2 - left / 2, 0, z(row)));
            cells.forEach((priorities, bucket) => {
                const plate = new THREE.Mesh(tile, new THREE.MeshLambertMaterial({ color: theme === 'dark' ? (bucket ? '#33363d' : '#43302d') : bucket ? '#dcdad2' : '#e6d3cc' }));
                plate.position.set(x(bucket), 0, z(row));
                plate.receiveShadow = true;
                plate.userData = { person, bucket };
                tiles.push(plate);
                stage.scene.add(plate);
                priorities.slice(0, MOST).forEach((priority, level) => {
                    const mesh = new THREE.Mesh(slice, new THREE.MeshStandardMaterial({ color: PRIORITY_COLOR[priority], roughness: 0.55 }));
                    mesh.position.set(x(bucket), 0.04 + level * SLICE + SLICE / 2, z(row));
                    mesh.castShadow = true;
                    mesh.userData = { person, bucket, rest: mesh.position.y };
                    towers.push(mesh);
                    stage.scene.add(mesh);
                });
                if (priorities.length) {
                    labels.add(String(priorities.length), new THREE.Vector3(x(bucket), Math.min(MOST, priorities.length) * SLICE + 0.45, z(row)), 'count-pin');
                }
            });
        });
        BUCKETS.forEach(({ label, short }, bucket) => labels.add(narrow ? short : label, new THREE.Vector3(x(bucket), 0, depth / 2 + 0.55), 'lane-pin'));

        const targets = [...towers, ...tiles];
        let drag: { x: number; moved: boolean } | null = null;
        const down = (e: PointerEvent) => (drag = { x: e.clientX, moved: false });
        const move = (e: PointerEvent) => {
            if (drag && Math.abs(e.clientX - drag.x) > 6) drag.moved = true;
            if (drag?.moved) {
                angle = Math.max(-0.6, Math.min(0.6, angle - (e.clientX - drag.x) * 0.005));
                drag.x = e.clientX;
                stage.request();
            } else stage.canvas.style.cursor = stage.pick(e, camera, targets) ? 'pointer' : 'grab';
        };
        const up = (e: PointerEvent) => {
            const hit = drag && !drag.moved ? stage.pick(e, camera, targets) : null;
            drag = null;
            if (hit) setPicked({ person: hit.userData.person as string, bucket: hit.userData.bucket as number });
        };
        const leave = () => (drag = null);
        stage.canvas.addEventListener('pointerdown', down);
        stage.canvas.addEventListener('pointermove', move);
        stage.canvas.addEventListener('pointerup', up);
        stage.canvas.addEventListener('pointerleave', leave);
        stage.canvas.addEventListener('pointercancel', leave);
        return () => {
            labels.remove();
            stage.dispose();
        };
    }, [picture, theme]);

    const chosen = picked ? (people.find(([id]) => id === picked.person)?.[1][picked.bucket] ?? []) : [];

    if (!people.length) return <p className="muted pad">No open task has a due date, so there is nothing to plot yet.</p>;

    return (
        <>
            {failed ? (
                <p className="muted pad">This browser cannot draw 3D graphics. The table below has the same numbers.</p>
            ) : (
                <figure className="scene">
                    <div ref={holder} className="scene-canvas tall" />
                    <figcaption>
                        <span>One slice per open task. Pick a tower to list its tasks, drag to turn.{undated > 0 && ` ${undated} without a date not shown.`}</span>
                        <span className="legend">
                            {Object.entries(PRIORITY_COLOR).reverse().map(([name, color]) => <span key={name}><i style={{ background: color }} />{name}</span>)}
                        </span>
                    </figcaption>
                </figure>
            )}
            {picked && (
                <div className="pad picked-list" aria-live="polite">
                    <h3>{nameOf(picked.person)} · {BUCKETS[picked.bucket].label}</h3>
                    {chosen.length ? (
                        <ul className="rows">{chosen.map((t) => <TaskRow key={t._id} task={t} project={projects.find((p) => p._id === t.project)} />)}</ul>
                    ) : (
                        <p className="muted">Nothing due.</p>
                    )}
                </div>
            )}
            <details className="scene-list" open={failed || undefined}>
                <summary>Show as a table</summary>
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr><th scope="col">Person</th>{BUCKETS.map((b) => <th key={b.label} scope="col">{b.label}</th>)}</tr>
                        </thead>
                        <tbody>
                            {people.map(([id, cells]) => (
                                <tr key={id}>
                                    <th scope="row">{nameOf(id)}</th>
                                    {cells.map((cell, bucket) => (
                                        <td key={bucket}>{cell.length ? <button className="link" aria-label={`${cell.length} for ${nameOf(id)}, ${BUCKETS[bucket].label}`} onClick={() => setPicked({ person: id, bucket })}>{cell.length}</button> : '0'}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </>
    );
}
