'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useTheme } from '@/components/ui';
import { addDays, formatDue, localToday, weekStart } from '@/lib/dates';
import type { Task } from '@/lib/types';
import { createStage, easeOut, floorLabel } from './stage';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STEP = 1.25;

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
        const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
        const today = localToday();
        const start = addDays(weekStart(today), -7);
        const pillars: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
        let distance = 16;
        let turn = 0;

        const stage = createStage({
            host,
            camera,
            onResize(width, height) {
                camera.aspect = width / height;
                distance = Math.max(17, 7.4 / Math.tan(THREE.MathUtils.degToRad(16)) / camera.aspect);
                camera.updateProjectionMatrix();
            },
            onFrame(time) {
                if (!stage) return false;
                pillars.forEach((p, i) => {
                    const t = stage.reduced ? 1 : easeOut((time - i * 0.014) / 0.8);
                    const height = (p.userData.height as number) * Math.max(0.05, t);
                    p.scale.y = height;
                    p.position.y = height / 2;
                    p.material.emissive.set(p.userData.day === chosen.current ? '#4a4a4a' : p.userData.hot ? '#2a2a2a' : '#000000');
                });
                const yaw = turn + (stage.reduced ? 0 : (1 - easeOut(time / 1.8)) * 0.8);
                camera.position.set(Math.sin(yaw) * distance * 0.62 - 0.8, distance * 0.66, Math.cos(yaw) * distance * 0.66);
                camera.lookAt(-0.8, 0, 1);
                return !stage.reduced && time < 2;
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }
        redraw.current = stage.request;

        const geometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.06);
        const muted = theme === 'dark' ? '#a8aaa4' : '#666a72';
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.14 }));
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        stage.scene.add(floor);

        for (let week = 0; week < 6; week += 1) {
            for (let day = 0; day < 7; day += 1) {
                const date = addDays(start, week * 7 + day);
                const due = tasks.filter((t) => t.dueDate === date);
                const openCount = due.filter((t) => t.status !== 'done').length;
                const color = !due.length
                    ? theme === 'dark' ? '#353840' : '#d6d4cb'
                    : !openCount ? '#3d7a5a' : date < today ? '#b4371f' : date === today ? '#c98a16' : '#2443b8';
                const pillar = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
                pillar.position.set((day - 3) * STEP, 0, (week - 2.5) * STEP);
                pillar.castShadow = true;
                pillar.receiveShadow = true;
                pillar.userData = { day: date, height: due.length ? 0.35 + Math.min(8, due.length) * 0.42 : 0.12, count: due.length };
                pillars.push(pillar);
                stage.scene.add(pillar);
            }
            const label = floorLabel(formatDue(addDays(start, week * 7)), 2.2, muted);
            label.position.set(-4 * STEP - 0.4, 0.01, (week - 2.5) * STEP);
            stage.scene.add(label);
        }
        DAYS.forEach((name, day) => {
            const label = floorLabel(name, 2.2, muted);
            label.position.set((day - 3) * STEP, 0.01, 3.5 * STEP);
            stage.scene.add(label);
        });

        let hot: (typeof pillars)[number] | null = null;
        let drag: { x: number; moved: boolean } | null = null;
        const at = (e: PointerEvent) => stage.pick(e, camera, pillars) as typeof hot;
        const down = (e: PointerEvent) => (drag = { x: e.clientX, moved: false });
        const move = (e: PointerEvent) => {
            if (drag && Math.abs(e.clientX - drag.x) > 4) drag.moved = true;
            if (drag?.moved) {
                turn = Math.max(-0.8, Math.min(0.8, turn - (e.clientX - drag.x) * 0.006));
                drag.x = e.clientX;
            } else {
                const next = at(e);
                if (hot) hot.userData.hot = false;
                hot = next;
                if (hot) hot.userData.hot = true;
                stage.canvas.style.cursor = hot ? 'pointer' : 'grab';
                setHover(hot ? `${formatDue(hot.userData.day)}: ${hot.userData.count} due` : '');
            }
            stage.request();
        };
        const up = (e: PointerEvent) => {
            const pillar = drag && !drag.moved ? at(e) : null;
            drag = null;
            if (pillar) pick.current(pillar.userData.day as string);
        };
        const leave = () => {
            drag = null;
            if (hot) hot.userData.hot = false;
            hot = null;
            setHover('');
            stage.request();
        };
        stage.canvas.addEventListener('pointerdown', down);
        stage.canvas.addEventListener('pointermove', move);
        stage.canvas.addEventListener('pointerup', up);
        stage.canvas.addEventListener('pointerleave', leave);
        stage.canvas.addEventListener('pointercancel', leave);
        return () => {
            redraw.current = undefined;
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
