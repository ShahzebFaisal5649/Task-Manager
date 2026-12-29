import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface Stage {
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    canvas: HTMLCanvasElement;
    reduced: boolean;
    /** Draw again; frames only run while there is something to do. */
    request: () => void;
    pick: (event: PointerEvent, camera: THREE.Camera, objects: THREE.Object3D[]) => THREE.Object3D | null;
    dispose: () => void;
}

interface Options {
    host: HTMLElement;
    camera: THREE.PerspectiveCamera;
    onResize?: (width: number, height: number) => void;
    /** Seconds since the first frame and since the last one. Return true to keep animating. */
    onFrame: (time: number, delta: number) => boolean;
}

/**
 * The plumbing every 3D view shares: sizing, room lighting, soft shadows, pausing off
 * screen and in hidden tabs, and freeing the graphics memory. Returns null without WebGL.
 */
export function createStage({ host, camera, onResize, onFrame }: Options): Stage | null {
    let renderer: THREE.WebGLRenderer;
    try {
        // Ask the browser first: three.js writes to the console when it cannot get a context itself.
        const surface = document.createElement('canvas');
        const context = surface.getContext('webgl2', { antialias: true, alpha: true });
        if (!context) return null;
        renderer = new THREE.WebGLRenderer({ canvas: surface, context, antialias: true, alpha: true });
    } catch {
        return null;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    const canvas = renderer.domElement;
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    // Light bounced around a room is what makes surfaces read as real materials.
    const room = new RoomEnvironment();
    const prefilter = new THREE.PMREMGenerator(renderer);
    const bounce = prefilter.fromScene(room, 0.04);
    scene.environment = bounce.texture;
    scene.environmentIntensity = 0.5;
    room.dispose();
    prefilter.dispose();
    scene.add(new THREE.HemisphereLight('#fdf8ee', '#8c7a63', 0.7));
    const sun = new THREE.DirectionalLight('#fff1dc', 2.1);
    sun.position.set(-7, 13, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 48 });
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    let visible = true;
    let frame: number | null = null;
    let first: number | null = null;
    let last = 0;
    const render = (now: number) => {
        frame = null;
        if (!visible || document.hidden) return;
        first ??= now;
        const delta = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
        last = now;
        const again = onFrame((now - first) / 1000, delta);
        renderer.render(scene, camera);
        if (again) request();
        else last = 0;
    };
    const request = () => {
        frame ??= requestAnimationFrame(render);
    };

    const sizes = new ResizeObserver(() => {
        const { width, height } = host.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        onResize?.(width, height);
        request();
    });
    sizes.observe(host);
    const sight = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) request();
    });
    sight.observe(host);
    document.addEventListener('visibilitychange', request);
    void document.fonts?.ready.then(request);

    const ray = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    return {
        scene,
        renderer,
        canvas,
        reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        request,
        pick(event, from, objects) {
            const box = canvas.getBoundingClientRect();
            pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
            ray.setFromCamera(pointer, from);
            return ray.intersectObjects(objects, false)[0]?.object ?? null;
        },
        dispose() {
            if (frame !== null) cancelAnimationFrame(frame);
            sizes.disconnect();
            sight.disconnect();
            document.removeEventListener('visibilitychange', request);
            scene.traverse((object) => {
                const mesh = object as THREE.Mesh;
                mesh.geometry?.dispose();
                for (const material of [mesh.material].flat() as (THREE.MeshStandardMaterial | undefined)[]) {
                    material?.map?.dispose();
                    material?.bumpMap?.dispose();
                    material?.dispose();
                }
            });
            sun.shadow.map?.dispose();
            bounce.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.remove();
        },
    };
}

const UP = new THREE.Vector3(0, 1, 0);

/** How far back along `towards` the camera must sit for the whole box to be in view. */
export function fitDistance(camera: THREE.PerspectiveCamera, towards: THREE.Vector3, box: THREE.Box3, target: THREE.Vector3) {
    const back = towards.clone().normalize();
    const right = new THREE.Vector3().crossVectors(UP, back).normalize();
    const up = new THREE.Vector3().crossVectors(back, right);
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const wide = tall * camera.aspect;
    const corner = new THREE.Vector3();
    let distance = 1;
    for (let i = 0; i < 8; i += 1) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target);
        const depth = corner.dot(back);
        distance = Math.max(distance, depth + Math.abs(corner.dot(right)) / wide, depth + Math.abs(corner.dot(up)) / tall);
    }
    return distance;
}

/** A canvas drawn once and used as a texture. */
export function drawn(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d')!);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
}

/** A fixed sequence of numbers, so textures and small irregularities look the same on every visit. */
export function scatter(seed = 7) {
    let state = seed;
    return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** Wood grain, painted line by line. */
function grain(dark: boolean) {
    const random = scatter(11);
    return drawn(1024, 1024, (c) => {
        c.fillStyle = dark ? '#4a3626' : '#c59a6b';
        c.fillRect(0, 0, 1024, 1024);
        const tones = dark ? ['#3a2a1d', '#56402c', '#322318', '#5e4832'] : ['#b3855a', '#d2aa7c', '#a97c52', '#cda272'];
        for (let i = 0; i < 520; i += 1) {
            const y = random() * 1024;
            const wave = 2 + random() * 7;
            const phase = random() * 6;
            c.strokeStyle = tones[Math.floor(random() * tones.length)];
            c.globalAlpha = 0.18 + random() * 0.4;
            c.lineWidth = 0.6 + random() * 3.2;
            c.beginPath();
            for (let x = 0; x <= 1024; x += 64) c.lineTo(x, y + Math.sin(x / 260 + phase) * wave);
            c.stroke();
        }
        // Joins between the planks.
        c.globalAlpha = 0.45;
        c.fillStyle = dark ? '#201610' : '#8a623f';
        for (let y = 255; y < 1000; y += 256) c.fillRect(0, y, 1024, 2);
        c.globalAlpha = 1;
    });
}

/** Fine specks used as a bump map: the tooth of paper, felt or painted wood. */
export function tooth(repeat = 2) {
    const random = scatter(23);
    const map = drawn(256, 256, (c) => {
        c.fillStyle = '#808080';
        c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 5200; i += 1) {
            c.fillStyle = random() > 0.5 ? '#a4a4a4' : '#5c5c5c';
            c.fillRect(random() * 256, random() * 256, 1.6, 1.6);
        }
    });
    map.colorSpace = THREE.NoColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeat, repeat);
    return map;
}

/** A solid wooden tabletop whose upper face is at y = 0. */
export function tabletop(width: number, depth: number, dark: boolean) {
    const map = grain(dark);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, width / 12), Math.max(1, depth / 12));
    const mesh = new THREE.Mesh(
        new RoundedBoxGeometry(width, 0.5, depth, 3, 0.14),
        new THREE.MeshStandardMaterial({ map, roughness: 0.62, bumpMap: tooth(6), bumpScale: 0.4 }),
    );
    mesh.position.y = -0.25;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    return mesh;
}

/** A felt mat lying on the table. */
export function mat(width: number, depth: number, color: string) {
    const mesh = new THREE.Mesh(
        new RoundedBoxGeometry(width, 0.07, depth, 2, 0.03),
        new THREE.MeshStandardMaterial({ color, roughness: 0.95, bumpMap: tooth(3), bumpScale: 1.2 }),
    );
    mesh.position.y = 0.035;
    mesh.receiveShadow = true;
    return mesh;
}

/** Card stock in a given colour. */
export const cardStock = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, bumpMap: tooth(1), bumpScale: 0.5 });

export const uiFont = (size: number, weight = 600) => `${weight} ${size}px 'Schibsted Grotesk', system-ui, sans-serif`;

export function fit(context: CanvasRenderingContext2D, text: string, width: number) {
    let shown = text;
    while (context.measureText(shown).width > width && shown.length > 3) shown = `${shown.slice(0, -2)}…`;
    return shown;
}

/**
 * HTML labels pinned to points in the scene: they stay sharp and readable at any width,
 * which text painted into a texture does not.
 */
export function pins(host: HTMLElement) {
    const all: { element: HTMLSpanElement; at: THREE.Vector3; align: 'centre' | 'left' }[] = [];
    const point = new THREE.Vector3();
    return {
        add(text: string, at: THREE.Vector3, className = '', align: 'centre' | 'left' = 'centre') {
            const element = document.createElement('span');
            element.className = `pin ${className}`;
            element.textContent = text;
            element.setAttribute('aria-hidden', 'true');
            host.appendChild(element);
            all.push({ element, at, align });
            return element;
        },
        place(camera: THREE.Camera) {
            camera.updateMatrixWorld();
            const { clientWidth, clientHeight } = host;
            for (const { element, at, align } of all) {
                point.copy(at).project(camera);
                // A label for something out of view would only pile up against the edge.
                element.style.visibility = Math.abs(point.x) > 1.12 ? 'hidden' : 'visible';
                const width = element.offsetWidth;
                const left = ((point.x + 1) / 2) * clientWidth - (align === 'centre' ? width / 2 : 0);
                const x = Math.max(3, Math.min(clientWidth - width - 3, left));
                const height = element.offsetHeight;
                const y = Math.max(2, Math.min(clientHeight - height - 2, ((1 - point.y) / 2) * clientHeight - height / 2));
                element.style.transform = `translate(${x}px, ${y}px)`;
            }
        },
        remove: () => all.forEach(({ element }) => element.remove()),
    };
}

interface Gestures {
    /** A press and release without dragging. */
    tap: (event: PointerEvent) => void;
    /** Sideways dragging, in pixels moved since the last call. */
    drag: (pixels: number) => void;
    /** A mouse moving with no button down; null when it leaves. */
    hover?: (event: PointerEvent | null) => void;
    /** The end of a drag, with its total distance. */
    release?: (pixels: number) => void;
}

/** Tells a click from a drag, for mouse and finger alike. */
export function gestures(canvas: HTMLCanvasElement, { tap, drag, hover, release }: Gestures) {
    let held: { start: number; x: number; y: number; moved: boolean } | null = null;
    canvas.addEventListener('pointerdown', (e) => (held = { start: e.clientX, x: e.clientX, y: e.clientY, moved: false }));
    canvas.addEventListener('pointermove', (e) => {
        if (held && Math.hypot(e.clientX - held.start, e.clientY - held.y) > 6) held.moved = true;
        if (held?.moved) {
            drag(e.clientX - held.x);
            held.x = e.clientX;
        } else if (!held && e.pointerType === 'mouse') hover?.(e);
    });
    canvas.addEventListener('pointerup', (e) => {
        if (held?.moved) release?.(e.clientX - held.start);
        else if (held) tap(e);
        held = null;
    });
    canvas.addEventListener('pointercancel', () => (held = null));
    canvas.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse') {
            held = null;
            hover?.(null);
        }
    });
}

export const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
