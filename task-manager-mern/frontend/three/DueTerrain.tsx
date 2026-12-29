'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useTheme } from '@/components/ui';
import { addDays, formatDue, localToday, weekStart } from '@/lib/dates';
import type { Task } from '@/lib/types';
import { cardStock, createStage, easeOut, fitDistance, gestures, pins, tabletop } from './stage';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Six weeks of deadlines as a landscape: each pillar is a day, its height the number of
 * tasks due. Hills show the crunches before they arrive.
 */
export default function DueTerrain({ tasks, selected, onSelect }: { tasks: Task[]; selected: string | null; onSelect: (day: string) => void }) {
    const holder = useRef<HTMLDivElement>(null);
    const pick = useRef(onSelect);
    const chosen = useRef(selected);
    const redraw = useRef<() => void>(undefined);
    const theme = useTheme();
    const [hover, setHover] = useState('');
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        pick.current = onSelect;
        chosen.current = selected;
        redraw.current?.();
    }, [onSelect, selected]);

    useEffect(() => {
        const host = holder.current!;
        const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
        const today = localToday();
        const start = addDays(weekStart(today), -7);
        const narrow = host.clientWidth < 600;
        const pillars: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
        const labels = pins(host);
        const step = 1.2;
        const weekSpace = narrow ? 1.9 : 1.8;
        const left = -3.5 * step - weekSpace;
        // Exactly the tabletop, plus room for the tallest pillar.
        const bounds = new THREE.Box3(new THREE.Vector3(left, -0.5, 0.4 - (6 * step + 1.5) / 2), new THREE.Vector3(3.5 * step + 0.3, 1.6, 0.4 + (6 * step + 1.5) / 2));
        const target = bounds.getCenter(new THREE.Vector3());
        const towards = new THREE.Vector3();
        let turn = 0;

        const stage = createStage({
            host,
            camera,
            onFrame(time) {
                if (!stage) return false;
                pillars.forEach((p, i) => {
                    const t = stage.reduced ? 1 : easeOut((time - i * 0.014) / 0.8);
                    const height = (p.userData.height as number) * Math.max(0.05, t);
                    p.scale.y = height;
                    p.position.y = height / 2;
                    p.material.emissive.set(p.userData.day === chosen.current ? '#4a4a4a' : p.userData.hot ? '#2a2a2a' : '#000000');
                });
                const yaw = turn + (stage.reduced ? 0 : (1 - easeOut(time / 1.8)) * 0.7);
                // Steeper on a phone, so the six weeks fill a tall, narrow box.
                towards.set(Math.sin(yaw) * 0.55, narrow ? 1.1 : 0.75, Math.cos(yaw) * 0.62).normalize();
                camera.position.copy(target).addScaledVector(towards, fitDistance(camera, towards, bounds, target));
                camera.lookAt(target);
                labels.place(camera);
                return !stage.reduced && time < 2;
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }
        redraw.current = stage.request;

        const dark = theme === 'dark';
        const geometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.06);
        const table = tabletop(3.5 * step + 0.3 - left, 6 * step + 1.5, dark);
        table.position.x = (3.5 * step + 0.3 + left) / 2;
        table.position.z = 0.4;
        stage.scene.add(table);

        for (let week = 0; week < 6; week += 1) {
            for (let day = 0; day < 7; day += 1) {
                const date = addDays(start, week * 7 + day);
                const due = tasks.filter((t) => t.dueDate === date);
                const openCount = due.filter((t) => t.status !== 'done').length;
                const color = !due.length
                    ? dark ? '#3b403b' : '#efe8d8'
                    : !openCount ? '#3d7a5a' : date < today ? '#b4371f' : date === today ? '#c98a16' : '#2443b8';
                const pillar = new THREE.Mesh(geometry, cardStock(color));
                pillar.position.set((day - 3) * step, 0, (week - 2.5) * step);
                pillar.castShadow = true;
                pillar.receiveShadow = true;
                pillar.userData = { day: date, height: due.length ? 0.35 + Math.min(8, due.length) * 0.42 : 0.1, count: due.length };
                pillars.push(pillar);
                stage.scene.add(pillar);
            }
            labels.add(formatDue(addDays(start, week * 7)), new THREE.Vector3(left + 0.15, 0, (week - 2.5) * step), 'row-pin', 'left');
        }
        DAYS.forEach((name, day) => labels.add(narrow ? name.slice(0, 2) : name, new THREE.Vector3((day - 3) * step, 0, 3.5 * step), 'lane-pin'));

        let hot: (typeof pillars)[number] | null = null;
        const at = (e: PointerEvent) => stage.pick(e, camera, pillars) as typeof hot;
        const mark = (next: typeof hot) => {
            if (hot) hot.userData.hot = false;
            hot = next;
            if (hot) hot.userData.hot = true;
            stage.canvas.style.cursor = hot ? 'pointer' : 'grab';
            setHover(hot ? `${formatDue(hot.userData.day)}: ${hot.userData.count} due` : '');
            stage.request();
        };
        gestures(stage.canvas, {
            tap: (e) => {
                const pillar = at(e);
                if (pillar) pick.current(pillar.userData.day as string);
            },
            drag: (pixels) => {
                turn = Math.max(-0.7, Math.min(0.7, turn - pixels * 0.005));
                stage.request();
            },
            hover: (e) => mark(e ? at(e) : null),
        });
        return () => {
            redraw.current = undefined;
            labels.remove();
            stage.dispose();
        };
    }, [tasks, theme]);

    if (failed) return <p className="muted pad">This browser cannot draw 3D graphics. The month below has the same dates.</p>;

    return (
        <figure className="scene">
            <div ref={holder} className="scene-canvas" />
            <figcaption>
                <span aria-live="polite">{hover || 'Six weeks of deadlines. Taller means more due. Click a day, drag to turn.'}</span>
                <span className="legend">
                    <span><i style={{ background: '#b4371f' }} />late</span>
                    <span><i style={{ background: '#c98a16' }} />today</span>
                    <span><i style={{ background: '#2443b8' }} />coming</span>
                    <span><i style={{ background: '#3d7a5a' }} />all done</span>
                </span>
            </figcaption>
        </figure>
    );
}
