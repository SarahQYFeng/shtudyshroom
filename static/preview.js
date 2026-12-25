import { createGardenScene } from "./scene.js";

const COLORS = [
    "#EF7565",
    "#F3A66A",
    "#F2CE65",
    "#68C9AC",
    "#79BCE8",
    "#AB8DDB",
    "#EC9DB7",
    "#AE806B",
];

const MODELS = [
    "mushroom-03",
    "mushroom-04",
    "mushroom-05",
    "mushroom-06",
    "mushroom-08",
];

const PREVIEW_SEED = 17;

const SAMPLE = {
    room_seed: PREVIEW_SEED,
    plots: [
        {
            index: 0,
            x: 0,
            z: 0,
            size: 4,
            mushrooms: [
                { model: "mushroom-03", color: "#EF7565", x: 1.1, z: 1.2, rotation: 0.2, stem_scale: 1, cap_scale: 1 },
                { model: "mushroom-04", color: "#79BCE8", x: 2.6, z: 1.5, rotation: 1.1, stem_scale: 0.85, cap_scale: 0.9 },
                { model: "mushroom-08", color: "#AB8DDB", x: 1.8, z: 2.8, rotation: 2.2, stem_scale: 0.7, cap_scale: 0.75 },
            ],
        },
        {
            index: 1,
            x: 4,
            z: 0,
            size: 4,
            mushrooms: [
                { model: "mushroom-05", color: "#F2CE65", x: 1.3, z: 1.4, rotation: 0.6, stem_scale: 0.55, cap_scale: 0.6 },
                { model: "mushroom-06", color: "#68C9AC", x: 2.7, z: 2.5, rotation: 1.7, stem_scale: 0.4, cap_scale: 0.45 },
            ],
        },
        {
            index: 2,
            x: 0,
            z: 4,
            size: 4,
            mushrooms: [
                { model: "mushroom-03", color: "#EC9DB7", x: 2.0, z: 1.8, rotation: 0.9, stem_scale: 0.3, cap_scale: 0.35 },
                { model: "mushroom-04", color: "#AE806B", x: 1.2, z: 2.9, rotation: 2.5, stem_scale: 0.25, cap_scale: 0.3 },
            ],
        },
    ],
};

function plotsForCount(count) {
    const size = 4;
    const plots = [];
    for (let index = 0; index < count; index += 1) {
        const group = Math.floor(index / 4);
        const local = index % 4;
        const mushrooms = [];
        for (let i = 0; i < COLORS.length; i += 1) {
            mushrooms.push({
                model: MODELS[i % MODELS.length],
                color: COLORS[i],
                x: 0.7 + (i % 4) * 0.85,
                z: 0.7 + Math.floor(i / 4) * 1.6,
                rotation: i * 0.4,
                stem_scale: 0.7,
                cap_scale: 0.7,
            });
        }
        plots.push({
            index,
            x: group * 2 * size + (local % 2) * size,
            z: Math.floor(local / 2) * size,
            size,
            mushrooms,
        });
    }
    return { room_seed: PREVIEW_SEED, plots };
}

const canvas = document.querySelector("#garden-canvas");
const garden = createGardenScene(canvas);
garden.setData(SAMPLE);

document.querySelector("#download-preview")?.addEventListener("click", () => {
    const link = document.createElement("a");
    link.href = garden.exportPNG();
    link.download = "sh-tudy-shroom-preview.png";
    link.click();
});

document.querySelectorAll("[data-plots]").forEach((button) => {
    button.addEventListener("click", () => {
        const count = Number(button.dataset.plots);
        if (count === 3) {
            garden.setData(SAMPLE);
        } else {
            garden.setData(plotsForCount(count));
        }
    });
});
