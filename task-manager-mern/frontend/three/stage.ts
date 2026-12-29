import * as THREE from 'three';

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
    camera: THREE.OrthographicCamera | THREE.PerspectiveCamera;
    onResize: (width: number, height: number) => void;
    /** Seconds since the first frame and since the last one. Return true to keep animating. */
    onFrame: (time: number, delta: number) => boolean;
}

/**
 * The plumbing every 3D view shares: sizing, soft shadows, pausing off screen and in
 * hidden tabs, and freeing the graphics memory. Returns null without WebGL.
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
    const canvas = renderer.domElement;
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffffff', '#77736a', 1.9));
    const sun = new THREE.DirectionalLight('#fff6e6', 1.7);
    sun.position.set(6, 12, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 40 });
    sun.shadow.radius = 4;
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
        onResize(width, height);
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
                for (const material of [mesh.material].flat() as (THREE.MeshBasicMaterial | undefined)[]) {
                    material?.map?.dispose();
                    material?.dispose();
                }
            });
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.remove();
        },
    };
}

/**
 * HTML labels pinned to points in the scene: they stay sharp and readable at any width,
 * which text painted into a texture does not.
 */
export function pins(host: HTMLElement) {
    const all: { element: HTMLSpanElement; at: THREE.Vector3 }[] = [];
    const point = new THREE.Vector3();
    return {
        add(text: string, at: THREE.Vector3, className = '') {
            const element = document.createElement('span');
            element.className = `pin ${className}`;
            element.textContent = text;
            element.setAttribute('aria-hidden', 'true');
            host.appendChild(element);
            all.push({ element, at });
        },
        place(camera: THREE.Camera) {
            camera.updateMatrixWorld();
            const { clientWidth, clientHeight } = host;
            for (const { element, at } of all) {
                point.copy(at).project(camera);
                const half = element.offsetWidth / 2;
                const x = Math.max(half + 2, Math.min(clientWidth - half - 2, ((point.x + 1) / 2) * clientWidth));
                element.style.transform = `translate(${x - half}px, ${((1 - point.y) / 2) * clientHeight - element.offsetHeight / 2}px)`;
            }
        },
        remove: () => all.forEach(({ element }) => element.remove()),
    };
}

/** A canvas drawn once and used as a texture. */
export function drawn(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d')!);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

export const uiFont = (size: number, weight = 600) => `${weight} ${size}px 'Schibsted Grotesk', system-ui, sans-serif`;

export function fit(context: CanvasRenderingContext2D, text: string, width: number) {
    let shown = text;
    while (context.measureText(shown).width > width && shown.length > 3) shown = `${shown.slice(0, -2)}…`;
    return shown;
}

/** A flat label lying on the floor. */
export function floorLabel(text: string, width: number, color: string) {
    const map = drawn(512, 96, (c) => {
        c.font = uiFont(48);
        c.fillStyle = color;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(fit(c, text, 490), 256, 50);
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * 96) / 512), new THREE.MeshBasicMaterial({ map, transparent: true }));
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
}

export const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
