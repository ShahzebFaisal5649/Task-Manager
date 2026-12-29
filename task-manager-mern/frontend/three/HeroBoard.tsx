'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PRIORITY_COLOR } from '@/lib/colors';
import { cardStock, createStage, drawn, easeOut, fitDistance, gestures, mat, pins, scatter, tabletop, uiFont } from './stage';

const LANES = ['To do', 'In progress', 'In review', 'Done'];
const CARDS: [string, keyof typeof PRIORITY_COLOR, number][] = [
    ['Choose portfolio photos', 'high', 0],
    ['Write services copy', 'medium', 0],
    ['Set up contact form', 'low', 0],
    ['Draft page layouts', 'high', 1],
    ['Compress images', 'medium', 1],
    ['Check on a phone', 'medium', 2],
    ['Proofread captions', 'low', 2],
    ['Book a photographer', 'high', 0],
    ['Register the domain', 'low', 3],
    ['Agree the sitemap', 'low', 3],
];
/** Four columns side by side, or two by two on a phone so the cards stay readable. */
function layout(narrow: boolean) {
    return {
        x: (lane: number) => (narrow ? (lane % 2 ? 1.32 : -1.32) : (lane - 1.5) * 2.7),
        z: (lane: number, slot: number) => (narrow ? (lane < 2 ? -3.75 : 0.95) + slot * 0.92 : -2.05 + slot * 1.45),
        // Overlapping cards lie on top of the one before.
        y: (slot: number) => 0.17 + (narrow ? slot * 0.07 : 0),
    };
}

/** The top of an index card: title over two lines, so it stays legible when small. */
function face(title: string, priority: keyof typeof PRIORITY_COLOR, done: boolean) {
    return drawn(512, 256, (c) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, 512, 256);
        c.fillStyle = done ? '#9a9daa' : PRIORITY_COLOR[priority];
        c.fillRect(0, 0, 512, 26);
        c.fillStyle = done ? '#6c6f7a' : '#1b1d22';
        c.font = uiFont(58, 700);
        const lines = [''];
        for (const word of title.split(' ')) {
            const last = lines.length - 1;
            const next = lines[last] ? `${lines[last]} ${word}` : word;
            if (c.measureText(next).width > 456 && lines[last]) lines.push(word);
            else lines[last] = next;
        }
        lines.slice(0, 2).forEach((line, i) => c.fillText(line, 28, 100 + i * 66));
        c.font = uiFont(36, 600);
        c.fillStyle = done ? '#1f8a5b' : PRIORITY_COLOR[priority];
        c.fillText(done ? 'finished' : `${priority} priority`, 28, 232);
    });
}

interface Card {
    mesh: THREE.Mesh;
    top: THREE.MeshStandardMaterial;
    index: number;
    lane: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
    t: number;
}

/** A working board on a wooden table: cards travel towards Done, and a click sends one on. */
export default function HeroBoard({ dark = false }: { dark?: boolean }) {
    const holder = useRef<HTMLDivElement>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const host = holder.current!;
        const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
        const pointer = { x: 0, y: 0 };
        const eye = { x: 0, y: 0 };
        const narrow = host.clientWidth < 600;
        const place = layout(narrow);
        const target = new THREE.Vector3(0, 0, narrow ? 0 : 0.15);
        const box = narrow
            ? new THREE.Box3(new THREE.Vector3(-2.75, 0, -4.7), new THREE.Vector3(2.75, 0.7, 4.7))
            : new THREE.Box3(new THREE.Vector3(-5.5, 0, -3), new THREE.Vector3(5.5, 0.9, 3.4));
        const towards = new THREE.Vector3();
        const cards: Card[] = [];
        const labels = pins(host);

        const stage = createStage({
            host,
            camera,
            onFrame(time, delta) {
                if (!stage) return false;
                for (const card of cards) {
                    if (card.t >= 1) continue;
                    card.t = Math.min(1, card.t + delta / 0.95);
                    const e = stage.reduced ? 1 : easeOut(card.t);
                    card.mesh.position.lerpVectors(card.from, card.to, e);
                    card.mesh.position.y += Math.sin(Math.PI * e) * 1.6;
                    card.mesh.rotation.z = -Math.sin(Math.PI * e) * 0.2 * Math.sign(card.to.x - card.from.x);
                }
                eye.x += (pointer.x - eye.x) * 0.05;
                eye.y += (pointer.y - eye.y) * 0.05;
                const intro = stage.reduced ? 1 : easeOut(time / 1.8);
                const scroll = Math.min(1, window.scrollY / 700);
                const yaw = -0.14 + eye.x * 0.2 + (1 - intro) * 0.6;
                const pitch = (narrow ? 1.15 : 0.95) + eye.y * 0.07 + scroll * (narrow ? 0.15 : 0.3);
                towards.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
                const distance = fitDistance(camera, towards, box, target) * (1.3 - intro * 0.3);
                camera.position.copy(target).addScaledVector(towards, distance);
                camera.lookAt(target);
                labels.place(camera);
                // Frames are only drawn while something is moving: a still table costs nothing.
                const settling = Math.abs(pointer.x - eye.x) + Math.abs(pointer.y - eye.y) > 0.002;
                return cards.some((c) => c.t < 1) || (!stage.reduced && (time < 1.8 || settling));
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }

        const slotOf = (lane: number, except: Card) => cards.filter((c) => c !== except && c.lane === lane).length;
        const settle = (card: Card, lane: number, slot: number) => {
            card.from.copy(card.mesh.position);
            card.to.set(place.x(lane), place.y(slot), place.z(lane, slot));
            card.lane = lane;
            card.t = 0;
        };
        const repaint = (card: Card) => {
            card.top.map?.dispose();
            const [title, priority] = CARDS[card.index];
            card.top.map = face(title, priority, card.lane === 3);
            card.top.needsUpdate = true;
        };
        function advance(card: Card | undefined) {
            if (!card) return;
            const old = card.lane;
            const lane = (old + 1) % LANES.length;
            settle(card, lane, slotOf(lane, card));
            repaint(card);
            cards
                .filter((c) => c !== card && c.lane === old)
                .sort((a, b) => a.to.z - b.to.z)
                .forEach((c, slot) => Math.abs(c.to.z - place.z(c.lane, slot)) > 0.01 && settle(c, c.lane, slot));
            stage!.request();
        }
        /** Work flows rightwards; a crowded Done column sends one back to the start. */
        function pickNext() {
            const done = cards.filter((c) => c.lane === 3);
            if (done.length >= 4) return done[0];
            const open = cards.filter((c) => c.lane < 3 && slotOf(c.lane + 1, c) < 4);
            return open[Math.floor(Math.random() * open.length)];
        }

        stage.scene.add(tabletop(narrow ? 5.6 : 11.4, narrow ? 9.6 : 6.8, dark));
        LANES.forEach((name, lane) => {
            const tray = mat(2.5, narrow ? 4.4 : 5.8, lane === 3 ? '#3d8f6c' : '#e4e5ec');
            tray.position.x = place.x(lane);
            tray.position.z = narrow ? (lane < 2 ? -2.35 : 2.35) : 0.1;
            stage.scene.add(tray);
            labels.add(name, narrow ? new THREE.Vector3(place.x(lane), 0.5, lane < 2 ? -4.55 : 0.15) : new THREE.Vector3(place.x(lane), 0.1, 3.15), 'lane-pin');
        });

        const geometry = new RoundedBoxGeometry(2.25, 0.12, 1.26, 3, 0.04);
        const flat = new THREE.PlaneGeometry(2.21, 1.22);
        const counts = [0, 0, 0, 0];
        const random = scatter(5);
        CARDS.forEach(([title, priority, lane], index) => {
            const mesh = new THREE.Mesh(geometry, cardStock('#fbfbfd'));
            const top = new THREE.MeshStandardMaterial({ map: face(title, priority, lane === 3), roughness: 0.8 });
            const paper = new THREE.Mesh(flat, top);
            paper.rotation.x = -Math.PI / 2;
            paper.position.y = 0.062;
            paper.receiveShadow = true;
            mesh.add(paper);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            // Nobody lays cards down perfectly square.
            mesh.rotation.y = (random() - 0.5) * 0.07;
            const slot = counts[lane]++;
            mesh.position.set(place.x(lane), place.y(slot), place.z(lane, slot));
            stage.scene.add(mesh);
            cards.push({ mesh, top, index, lane, from: mesh.position.clone(), to: mesh.position.clone(), t: 1 });
        });

        const cardAt = (e: PointerEvent) => {
            const hit = stage.pick(e, camera, cards.map((c) => c.mesh));
            return cards.find((c) => c.mesh === hit);
        };
        const move = (e: PointerEvent) => {
            const area = host.getBoundingClientRect();
            pointer.x = ((e.clientX - area.left) / area.width - 0.5) * 2;
            pointer.y = ((e.clientY - area.top) / area.height - 0.5) * 2;
            stage.request();
        };
        stage.canvas.addEventListener('pointermove', move);
        gestures(stage.canvas, {
            tap: (e) => {
                advance(cardAt(e));
                next(2500);
            },
            drag: () => {},
            hover: (e) => (stage.canvas.style.cursor = e && cardAt(e) ? 'pointer' : 'default'),
        });
        let timer = 0;
        /** Sends a card on by itself now and then, unless the reader asked for less motion. */
        function next(after: number) {
            clearTimeout(timer);
            if (stage!.reduced) return;
            timer = window.setTimeout(() => {
                const area = host.getBoundingClientRect();
                if (!document.hidden && area.bottom > 0 && area.top < window.innerHeight) advance(pickNext());
                next(1900);
            }, after);
        }
        next(1500);
        const scrolled = () => stage.request();
        window.addEventListener('scroll', scrolled, { passive: true });
        return () => {
            window.removeEventListener('scroll', scrolled);
            clearTimeout(timer);
            labels.remove();
            stage.dispose();
        };
    }, [dark]);

    if (failed) {
        return (
            <div className="hero-fallback">
                {LANES.map((name, lane) => (
                    <div key={name}>
                        <h3>{name}</h3>
                        {CARDS.filter((c) => c[2] === lane).map(([title]) => <p key={title}>{title}</p>)}
                    </div>
                ))}
            </div>
        );
    }
    return <div ref={holder} className="hero-canvas" role="img" aria-label="A task board with cards moving from To do to Done. Click a card to move it on." />;
}
