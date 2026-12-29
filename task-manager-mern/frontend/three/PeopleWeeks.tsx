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
import { cardStock, createStage, easeOut, fitDistance, gestures, mat, pins, tabletop } from './stage';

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
        const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
        const narrow = host.clientWidth < 600;
        const depth = rows.length * ROW;
        const nameSpace = narrow ? 1.4 : 3.4;
        const left = -(BUCKETS.length / 2) * COL - nameSpace;
        const right = (BUCKETS.length / 2) * COL + 0.2;
        const tallest = Math.max(1, ...rows.flatMap(([, , cells]) => cells.map((c) => Math.min(MOST, c.length))));
        const x = (bucket: number) => (bucket - (BUCKETS.length - 1) / 2) * COL;
        const z = (row: number) => (row - (rows.length - 1) / 2) * ROW;
        const towers: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
        const labels = pins(host);
        const bounds = new THREE.Box3(new THREE.Vector3(left, -0.3, -depth / 2 - 0.4), new THREE.Vector3(right, tallest * SLICE + 0.5, depth / 2 + 1.1));
        const target = bounds.getCenter(new THREE.Vector3());
        const towards = new THREE.Vector3();
        let angle = 0.12;

        const stage = createStage({
            host,
            camera,
            onFrame(time) {
                if (!stage) return false;
                towers.forEach((tower, i) => {
                    const t = stage.reduced ? 1 : easeOut((time - i * 0.012) / 0.7);
                    tower.position.y = (tower.userData.rest as number) * t;
                    tower.scale.y = Math.max(0.01, t);
                });
                const swing = stage.reduced ? 0 : (1 - easeOut(time / 1.4)) * 0.4;
                towards.set(Math.sin(angle + swing) * 0.6, narrow ? 1 : 0.78, Math.cos(angle + swing) * 0.66).normalize();
                camera.position.copy(target).addScaledVector(towards, fitDistance(camera, towards, bounds, target) * 1.02);
                camera.lookAt(target);
                labels.place(camera);
                return !stage.reduced && time < 1.6;
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }

        const dark = theme === 'dark';
        const slice = new RoundedBoxGeometry(1, SLICE - 0.05, 0.9, 2, 0.05);
        const table = tabletop(right - left, depth + 1.6, dark);
        table.position.x = (left + right) / 2;
        table.position.z = 0.35;
        stage.scene.add(table);
        const tiles: THREE.Mesh[] = [];

        rows.forEach(([person, name, cells], row) => {
            const initials = name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
            labels.add(narrow ? (person ? initials : '?') : name.length > 18 ? `${name.slice(0, 17)}…` : name, new THREE.Vector3(left + 0.2, 0.1, z(row)), 'row-pin', 'left');
            cells.forEach((priorities, bucket) => {
                const pad = mat(COL - 0.14, ROW - 0.18, bucket ? (dark ? '#2b2e37' : '#e4e5ec') : dark ? '#4a2b35' : '#f4c9cf');
                pad.position.x = x(bucket);
                pad.position.z = z(row);
                pad.userData = { person, bucket };
                tiles.push(pad);
                stage.scene.add(pad);
                priorities.slice(0, MOST).forEach((priority, level) => {
                    const mesh = new THREE.Mesh(slice, cardStock(PRIORITY_COLOR[priority]));
                    mesh.position.set(x(bucket), 0.08 + level * SLICE + SLICE / 2, z(row));
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                    mesh.userData = { person, bucket, rest: mesh.position.y };
                    towers.push(mesh);
                    stage.scene.add(mesh);
                });
                if (priorities.length) {
                    labels.add(String(priorities.length), new THREE.Vector3(x(bucket), Math.min(MOST, priorities.length) * SLICE + 0.5, z(row)), 'count-pin');
                }
            });
        });
        BUCKETS.forEach(({ label, short }, bucket) => labels.add(narrow ? short : label, new THREE.Vector3(x(bucket), 0.1, depth / 2 + 0.65), 'lane-pin'));

        const targets = [...towers, ...tiles];
        gestures(stage.canvas, {
            tap: (e) => {
                const hit = stage.pick(e, camera, targets);
                if (hit) setPicked({ person: hit.userData.person as string, bucket: hit.userData.bucket as number });
            },
            drag: (pixels) => {
                angle = Math.max(-0.6, Math.min(0.6, angle - pixels * 0.005));
                stage.request();
            },
            hover: (e) => (stage.canvas.style.cursor = e && stage.pick(e, camera, targets) ? 'pointer' : 'grab'),
        });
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
