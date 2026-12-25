import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Sky } from "three/addons/objects/Sky.js";

const MATCHA = "#9DC878";
const STEM_COLOR = "#F3E6C8";
const SPOT_TEXTURE_SIZE = 256;
const SPOT_LAYOUT_COUNT = 3;
const SPOT_CIRCLE_COUNT = 10;
const SPOT_RADIUS_MIN = 20;
const SPOT_RADIUS_MAX = 36;
const SPOT_CHANCE = 0.4;
const SPOT_OPACITY = 0.8;
const YAW = THREE.MathUtils.degToRad(45);
const PITCH = THREE.MathUtils.degToRad(32);
const FRAME_PADDING = 1.28;
const SKY_FOV = 40;
const SKY_ELEVATION = THREE.MathUtils.degToRad(32);
const SKY_SCALE = 10000;
const SKY_FAR = 30000;
const ENV_INTENSITY = 0.5;
const SUN_INTENSITY = 1.8;
const EXPOSURE = 0.7;

const MODEL_IDS = [
    "mushroom-03",
    "mushroom-04",
    "mushroom-05",
    "mushroom-06",
    "mushroom-08",
];

const geometryCache = new Map();
const capMaterialCache = new Map();
const stemMaterial = new THREE.MeshStandardMaterial({
    color: STEM_COLOR,
    roughness: 0.85,
    metalness: 0,
});
const groundTopMaterial = new THREE.MeshStandardMaterial({
    color: MATCHA,
    roughness: 0.95,
    metalness: 0,
});

function cachedGeometry(key, factory) {
    if (!geometryCache.has(key)) {
        geometryCache.set(key, factory());
    }
    return geometryCache.get(key);
}

function capMaterial(model, color) {
    const key = `${model}|${color}`;
    if (!capMaterialCache.has(key)) {
        capMaterialCache.set(
            key,
            new THREE.MeshStandardMaterial({
                color,
                roughness: 0.72,
                metalness: 0,
            })
        );
    }
    return capMaterialCache.get(key);
}

function addMesh(parent, geometry, material, position, scale) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (position) {
        mesh.position.copy(position);
    }
    if (scale) {
        mesh.scale.copy(scale);
    }
    parent.add(mesh);
    return mesh;
}

function mulberry32(seed) {
    let state = seed >>> 0;
    return function () {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function spotSeed(model, x, z, rotation) {
    const text = `${model}|${Number(x).toFixed(4)}|${Number(z).toFixed(4)}|${Number(rotation).toFixed(4)}`;
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function mixSeed(roomSeed, plotIndex, mushroomHash) {
    let hash = (Number(roomSeed) >>> 0) ^ 0x9e3779b9;
    hash = Math.imul(hash ^ ((Number(plotIndex) + 1) >>> 0), 16777619);
    hash = Math.imul(hash ^ (mushroomHash >>> 0), 16777619);
    return hash >>> 0;
}

function layoutSeed(roomSeed) {
    return Math.imul((Number(roomSeed) >>> 0) ^ 0x85ebca6b, 16777619) >>> 0;
}

function buildSpotLayouts(roomSeed) {
    // Shared A/B/C layouts. Coordinates are fractions of the canvas.
    // Keep circles off the UV seam and away from the pole, where caps stretch.
    const rand = mulberry32(layoutSeed(roomSeed));
    const layouts = [];
    const minGap = 8 / SPOT_TEXTURE_SIZE;

    for (let layoutIndex = 0; layoutIndex < SPOT_LAYOUT_COUNT; layoutIndex += 1) {
        const circles = [];
        let attempts = 0;
        while (circles.length < SPOT_CIRCLE_COUNT && attempts < 800) {
            attempts += 1;
            const radius = (SPOT_RADIUS_MIN + rand() * (SPOT_RADIUS_MAX - SPOT_RADIUS_MIN)) / SPOT_TEXTURE_SIZE;
            // Canvas top maps to the cap pole. Keep the larger circles on the
            // upper shoulder so they stay round on both domes and cones.
            const x = 0.12 + radius + rand() * (0.76 - 2 * radius);
            const y = 0.18 + radius + rand() * (0.42 - 2 * radius);
            const clear = circles.every((circle) => {
                const dx = circle.x - x;
                const dy = circle.y - y;
                return Math.hypot(dx, dy) >= circle.radius + radius + minGap;
            });
            if (clear) {
                circles.push({ x, y, radius });
            }
        }
        layouts.push(circles);
    }
    return layouts;
}

function paintSpotTexture(color, circles) {
    const canvas = document.createElement("canvas");
    canvas.width = SPOT_TEXTURE_SIZE;
    canvas.height = SPOT_TEXTURE_SIZE;
    const context = canvas.getContext("2d");
    context.fillStyle = color;
    context.fillRect(0, 0, SPOT_TEXTURE_SIZE, SPOT_TEXTURE_SIZE);
    context.fillStyle = `rgba(255, 255, 255, ${SPOT_OPACITY})`;
    for (const circle of circles) {
        context.beginPath();
        context.arc(
            circle.x * SPOT_TEXTURE_SIZE,
            circle.y * SPOT_TEXTURE_SIZE,
            circle.radius * SPOT_TEXTURE_SIZE,
            0,
            Math.PI * 2
        );
        context.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
}

function buildPlaceholderMushroom(model, capPaint) {
    const group = new THREE.Group();

    if (model === "mushroom-03") {
        addMesh(
            group,
            cachedGeometry("stem-03", () => new THREE.CylinderGeometry(0.16, 0.2, 0.55, 10)),
            stemMaterial,
            new THREE.Vector3(0, 0.275, 0)
        );
        addMesh(
            group,
            cachedGeometry("cap-03", () => new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
            capPaint,
            new THREE.Vector3(0, 0.5, 0),
            new THREE.Vector3(1.15, 0.72, 1.15)
        );
    } else if (model === "mushroom-04") {
        addMesh(
            group,
            cachedGeometry("stem-04", () => new THREE.CylinderGeometry(0.11, 0.14, 0.62, 10)),
            stemMaterial,
            new THREE.Vector3(0, 0.31, 0)
        );
        addMesh(
            group,
            cachedGeometry("cap-04", () => new THREE.SphereGeometry(0.34, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
            capPaint,
            new THREE.Vector3(0, 0.58, 0),
            new THREE.Vector3(1, 1.05, 1)
        );
    } else if (model === "mushroom-05") {
        addMesh(
            group,
            cachedGeometry("stem-05", () => new THREE.CylinderGeometry(0.07, 0.09, 0.78, 10)),
            stemMaterial,
            new THREE.Vector3(0, 0.39, 0)
        );
        addMesh(
            group,
            cachedGeometry("cap-05", () => new THREE.SphereGeometry(0.4, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42)),
            capPaint,
            new THREE.Vector3(0, 0.74, 0),
            new THREE.Vector3(1.2, 0.38, 1.2)
        );
    } else if (model === "mushroom-06") {
        addMesh(
            group,
            cachedGeometry("stem-06", () => new THREE.CylinderGeometry(0.1, 0.12, 0.58, 10)),
            stemMaterial,
            new THREE.Vector3(0, 0.29, 0)
        );
        addMesh(
            group,
            cachedGeometry("cap-06", () => new THREE.SphereGeometry(0.3, 14, 12)),
            capPaint,
            new THREE.Vector3(0, 0.62, 0)
        );
    } else {
        addMesh(
            group,
            cachedGeometry("stem-08", () => new THREE.CylinderGeometry(0.09, 0.12, 0.7, 10)),
            stemMaterial,
            new THREE.Vector3(0, 0.35, 0)
        );
        addMesh(
            group,
            cachedGeometry("cap-08", () => new THREE.ConeGeometry(0.28, 0.62, 12)),
            capPaint,
            new THREE.Vector3(0, 0.92, 0)
        );
    }

    group.userData.model = model;
    return group;
}

function makePlotMesh(size) {
    // Shallow box so the island has visible sides. Tops stay flush.
    const geometry = new THREE.BoxGeometry(size, 0.4, size);
    const mesh = new THREE.Mesh(geometry, groundTopMaterial);
    mesh.position.y = -0.2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

function contentBounds(plots) {
    if (!plots.length) {
        return { minX: -2, maxX: 2, minZ: -2, maxZ: 2, maxY: 2.2 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const plot of plots) {
        minX = Math.min(minX, plot.x);
        maxX = Math.max(maxX, plot.x + plot.size);
        minZ = Math.min(minZ, plot.z);
        maxZ = Math.max(maxZ, plot.z + plot.size);
    }
    return { minX, maxX, minZ, maxZ, maxY: 2.2 };
}

export function createGardenScene(canvas) {
    const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        preserveDrawingBuffer: true,
        alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = EXPOSURE;

    const scene = new THREE.Scene();
    const skyScene = new THREE.Scene();

    const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 80);
    const skyCamera = new THREE.PerspectiveCamera(SKY_FOV, 1, 0.1, SKY_FAR);
    skyCamera.position.set(0, 0, 0);
    skyCamera.rotation.order = "YXZ";
    skyCamera.rotation.set(SKY_ELEVATION, 0, 0);

    const garden = new THREE.Group();
    scene.add(garden);

    const sun = new THREE.DirectionalLight("#fff7ea", SUN_INTENSITY);
    sun.position.set(6, 10, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0008;
    scene.add(sun);
    scene.add(sun.target);

    const sky = new Sky();
    sky.scale.setScalar(SKY_SCALE);
    const uniforms = sky.material.uniforms;
    uniforms.turbidity.value = 2;
    uniforms.rayleigh.value = 3;
    uniforms.mieCoefficient.value = 0;
    uniforms.mieDirectionalG.value = 0.7;
    uniforms.sunPosition.value.set(-0.8, 0.19, 0.56);
    skyScene.add(sky);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(skyScene, 0, 1, SKY_FAR);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = ENV_INTENSITY;
    pmrem.dispose();
    const pmremBuilds = 1;

    let lastData = { plots: [] };
    let activeLayoutSeed = null;
    let spotLayouts = [];
    const spottedCapCache = new Map();

    function clearSpottedCapCache() {
        for (const entry of spottedCapCache.values()) {
            entry.texture.dispose();
            entry.material.dispose();
        }
        spottedCapCache.clear();
    }

    function ensureSpotLayouts(roomSeed) {
        const seed = Number(roomSeed) || 0;
        if (activeLayoutSeed === seed && spotLayouts.length === SPOT_LAYOUT_COUNT) {
            return;
        }
        clearSpottedCapCache();
        activeLayoutSeed = seed;
        spotLayouts = buildSpotLayouts(seed);
    }

    function spottedCapMaterial(color, layoutIndex) {
        const key = `${color}|${layoutIndex}`;
        if (!spottedCapCache.has(key)) {
            const texture = paintSpotTexture(color, spotLayouts[layoutIndex]);
            const material = new THREE.MeshStandardMaterial({
                color: "#ffffff",
                map: texture,
                roughness: 0.72,
                metalness: 0,
            });
            spottedCapCache.set(key, { texture, material });
        }
        return spottedCapCache.get(key).material;
    }

    function chooseCapMaterial(model, color, roomSeed, plotIndex, mushroom) {
        const rand = mulberry32(
            mixSeed(
                roomSeed,
                plotIndex,
                spotSeed(model, mushroom.x ?? 0, mushroom.z ?? 0, mushroom.rotation || 0)
            )
        );
        if (rand() < SPOT_CHANCE) {
            const layoutIndex = Math.min(SPOT_LAYOUT_COUNT - 1, Math.floor(rand() * SPOT_LAYOUT_COUNT));
            return spottedCapMaterial(color, layoutIndex);
        }
        return capMaterial(model, color);
    }

    function resize() {
        const width = canvas.clientWidth || 640;
        const height = canvas.clientHeight || 480;
        renderer.setSize(width, height, false);
        skyCamera.aspect = width / height;
        skyCamera.updateProjectionMatrix();
        frameCamera(lastData.plots, width / height);
        render();
    }

    function frameCamera(plots, aspect) {
        const bounds = contentBounds(plots);
        const centerX = (bounds.minX + bounds.maxX) / 2;
        const centerZ = (bounds.minZ + bounds.maxZ) / 2;
        const spanX = Math.max(bounds.maxX - bounds.minX, 2);
        const spanZ = Math.max(bounds.maxZ - bounds.minZ, 2);
        const radius = Math.sqrt(spanX * spanX + spanZ * spanZ) * 0.5 * FRAME_PADDING + 0.8 + bounds.maxY * 0.28;
        // Keep the garden inside both portrait and landscape canvases.
        const halfHeight = aspect < 1 ? radius / aspect : radius;

        camera.left = -halfHeight * aspect;
        camera.right = halfHeight * aspect;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.near = 0.1;
        camera.far = 80;
        camera.updateProjectionMatrix();

        const distance = 18;
        camera.position.set(
            centerX + distance * Math.cos(PITCH) * Math.sin(YAW),
            bounds.maxY + distance * Math.sin(PITCH),
            centerZ + distance * Math.cos(PITCH) * Math.cos(YAW)
        );
        camera.lookAt(centerX, 0.2, centerZ);
        updateShadow(plots, centerX, centerZ);
    }

    function updateShadow(plots, centerX, centerZ) {
        const bounds = contentBounds(plots);
        const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ, 4);
        const half = span * 0.75 + 4;
        sun.position.set(centerX + 6, 10, centerZ + 4);
        sun.target.position.set(centerX, 0, centerZ);
        sun.target.updateMatrixWorld();
        sun.shadow.camera.left = -half;
        sun.shadow.camera.right = half;
        sun.shadow.camera.top = half;
        sun.shadow.camera.bottom = -half;
        sun.shadow.camera.near = 0.5;
        sun.shadow.camera.far = 40;
        sun.shadow.camera.updateProjectionMatrix();
    }

    function clearGarden() {
        while (garden.children.length) {
            garden.remove(garden.children[0]);
        }
    }

    function setData(data) {
        lastData = data && data.plots ? data : { plots: [] };
        const roomSeed = lastData.room_seed ?? 0;
        ensureSpotLayouts(roomSeed);
        clearGarden();

        for (const plot of lastData.plots) {
            const plotGroup = new THREE.Group();
            plotGroup.position.set(plot.x + plot.size / 2, 0, plot.z + plot.size / 2);
            plotGroup.add(makePlotMesh(plot.size));

            for (const mushroom of plot.mushrooms || []) {
                const model = MODEL_IDS.includes(mushroom.model) ? mushroom.model : "mushroom-03";
                const color = mushroom.color || "#EF7565";
                const plant = buildPlaceholderMushroom(
                    model,
                    chooseCapMaterial(model, color, roomSeed, plot.index ?? 0, mushroom)
                );
                const stemScale = mushroom.stem_scale ?? 1;
                const capScale = mushroom.cap_scale ?? 1;
                plant.position.set(
                    (mushroom.x ?? plot.size / 2) - plot.size / 2,
                    0,
                    (mushroom.z ?? plot.size / 2) - plot.size / 2
                );
                plant.rotation.y = mushroom.rotation || 0;
                plant.scale.set(capScale, stemScale, capScale);
                plotGroup.add(plant);
            }

            garden.add(plotGroup);
        }

        resize();
    }

    function render() {
        renderer.clear(true, true, true);
        renderer.render(skyScene, skyCamera);
        renderer.clearDepth();
        renderer.render(scene, camera);
    }

    function exportPNG() {
        render();
        return canvas.toDataURL("image/png");
    }

    function dispose() {
        clearSpottedCapCache();
        envTarget.dispose();
        sky.geometry.dispose();
        sky.material.dispose();
        window.removeEventListener("resize", resize);
    }

    async function loadOriginalCluster(url = "/static/mushrooms.glb") {
        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync(url);
        return gltf.scene;
    }

    window.addEventListener("resize", resize);
    window.addEventListener("pagehide", dispose);
    resize();

    return {
        scene,
        camera,
        renderer,
        setData,
        render,
        resize,
        exportPNG,
        dispose,
        loadOriginalCluster,
        environmentReady: true,
        pmremBuilds,
    };
}
