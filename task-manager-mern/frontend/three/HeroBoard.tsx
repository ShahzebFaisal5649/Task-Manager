'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PRIORITY_COLOR } from '@/lib/colors';
import { createStage, drawn, easeOut, fit, floorLabel, uiFont } from './stage';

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
const laneX = (lane: number) => (lane - 1.5) * 2.75;
const slotZ = (slot: number) => -2.05 + slot * 1.22;

function face(title: string, priority: keyof typeof PRIORITY_COLOR, done: boolean) {
    return drawn(512, 224, (c) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, 512, 224);
        c.fillStyle = done ? '#9a9d94' : PRIORITY_COLOR[priority];
        c.fillRect(0, 0, 18, 224);
        c.fillStyle = done ? '#6b6f68' : '#16181d';
        c.font = uiFont(46);
        c.fillText(fit(c, title, 440), 46, 80);
        c.fillStyle = '#d9dbd4';
        c.fillRect(46, 112, 330, 14);
        c.fillRect(46, 144, 230, 14);
        c.font = uiFont(34, 600);
        c.fillStyle = done ? '#3d7a5a' : PRIORITY_COLOR[priority];
        c.fillText(done ? 'finished' : `${priority} priority`, 46, 200);
    });
}

interface Card {
    mesh: THREE.Mesh;
    top: THREE.MeshLambertMaterial;
    index: number;
    lane: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
    t: number;
}

/** A working board in three dimensions: cards travel towards Done, and a click sends one on. */
export default function HeroBoard() {
    const holder = useRef<HTMLDivElement>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const host = holder.current!;
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
        const pointer = { x: 0, y: 0 };
        const eye = { x: 0, y: 0 };
        let distance = 17;
        let wait = 1.4;
        const cards: Card[] = [];

        const stage = createStage({
            host,
            camera,
            onResize(width, height) {
                camera.aspect = width / height;
                // Far enough back that all four lanes fit, however narrow the window.
                distance = Math.max(12.8, 6.15 / Math.tan(THREE.MathUtils.degToRad(17)) / camera.aspect);
                camera.updateProjectionMatrix();
            },
            onFrame(time, delta) {
                if (!stage) return false;
                if (!stage.reduced) {
                    wait -= delta;
                    if (wait <= 0) {
                        advance(pickNext());
                        wait = 1.9;
                    }
                }
                for (const card of cards) {
                    if (card.t >= 1) continue;
                    card.t = Math.min(1, card.t + delta / 0.9);
                    const e = stage.reduced ? 1 : easeOut(card.t);
                    card.mesh.position.lerpVectors(card.from, card.to, e);
                    card.mesh.position.y += Math.sin(Math.PI * e) * 1.7;
                    card.mesh.rotation.z = -Math.sin(Math.PI * e) * 0.22 * Math.sign(card.to.x - card.from.x);
                }
                eye.x += (pointer.x - eye.x) * 0.05;
                eye.y += (pointer.y - eye.y) * 0.05;
                const intro = stage.reduced ? 1 : easeOut(time / 1.8);
                const scroll = Math.min(1, window.scrollY / 700);
                const yaw = -0.12 + eye.x * 0.25 + (1 - intro) * 0.7;
                const pitch = 0.98 + eye.y * 0.08 + scroll * 0.3;
                const far = distance * (1.3 - intro * 0.3);
                camera.position.set(Math.sin(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far);
                camera.lookAt(0, 0, 0.2);
                return !stage.reduced || cards.some((c) => c.t < 1);
            },
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }

        const slotOf = (lane: number, except: Card) => cards.filter((c) => c !== except && c.lane === lane).length;
        const settle = (card: Card, lane: number, slot: number) => {
            card.from.copy(card.mesh.position);
            card.to.set(laneX(lane), 0.22, slotZ(slot));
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
                .forEach((c, slot) => Math.abs(c.to.z - slotZ(slot)) > 0.01 && settle(c, c.lane, slot));
            stage!.request();
        }
        /** Work flows rightwards; a crowded Done column sends one back to the start. */
        function pickNext() {
            const done = cards.filter((c) => c.lane === 3);
            if (done.length >= 4) return done[0];
            const open = cards.filter((c) => c.lane < 3 && slotOf(c.lane + 1, c) < 4);
            return open[Math.floor(Math.random() * open.length)];
        }

        const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.16 }));
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.14;
        floor.receiveShadow = true;
        stage.scene.add(floor);
        LANES.forEach((name, lane) => {
            const tray = new THREE.Mesh(new RoundedBoxGeometry(2.55, 0.18, 5.4, 3, 0.09), new THREE.MeshLambertMaterial({ color: lane === 3 ? '#cfd9cc' : '#dcdad2' }));
            tray.position.set(laneX(lane), -0.03, -0.25);
            tray.receiveShadow = true;
            const label = floorLabel(name, 2.6, '#8a8d86');
            label.position.set(laneX(lane), 0, 2.95);
            stage.scene.add(tray, label);
        });

        const geometry = new RoundedBoxGeometry(2.3, 0.2, 1.05, 3, 0.07);
        const flat = new THREE.PlaneGeometry(2.2, 0.96);
        const counts = [0, 0, 0, 0];
        CARDS.forEach(([title, priority, lane], index) => {
            const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: '#ffffff' }));
            const top = new THREE.MeshLambertMaterial({ map: face(title, priority, lane === 3) });
            const paper = new THREE.Mesh(flat, top);
            paper.rotation.x = -Math.PI / 2;
            paper.position.y = 0.102;
            mesh.add(paper);
            mesh.castShadow = true;
            mesh.position.set(laneX(lane), 0.22, slotZ(counts[lane]++));
            stage.scene.add(mesh);
            cards.push({ mesh, top, index, lane, from: mesh.position.clone(), to: mesh.position.clone(), t: 1 });
        });

        const cardAt = (e: PointerEvent) => {
            const hit = stage.pick(e, camera, cards.map((c) => c.mesh));
            return cards.find((c) => c.mesh === hit);
        };
        const move = (e: PointerEvent) => {
            const box = host.getBoundingClientRect();
            pointer.x = ((e.clientX - box.left) / box.width - 0.5) * 2;
            pointer.y = ((e.clientY - box.top) / box.height - 0.5) * 2;
            stage.canvas.style.cursor = cardAt(e) ? 'pointer' : 'default';
            stage.request();
        };
        const click = (e: PointerEvent) => {
            advance(cardAt(e));
            wait = 2.5;
        };
        const scrolled = () => stage.request();
        stage.canvas.addEventListener('pointermove', move);
        stage.canvas.addEventListener('pointerup', click);
        window.addEventListener('scroll', scrolled, { passive: true });
        return () => {
            window.removeEventListener('scroll', scrolled);
            stage.dispose();
        };
    }, []);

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
