import { createGardenScene } from "./scene.js";

const canvas = document.querySelector("#garden-canvas");
const roomData = document.querySelector("#room-data");

if (canvas && roomData) {
    const garden = createGardenScene(canvas);
    garden.setData(JSON.parse(roomData.dataset.garden));

    document.addEventListener("garden-update", function () {
        garden.setData(JSON.parse(roomData.dataset.garden));
    });

    if (
        roomData.dataset.view === "summary" &&
        roomData.dataset.hasSnapshot === "0" &&
        garden.environmentReady
    ) {
        const blob = await (await fetch(garden.exportPNG())).blob();
        const form = new FormData();
        form.append("png", blob, "snapshot.png");
        await fetch("/r/" + roomData.dataset.invite + "/snapshot.png", {
            method: "POST",
            body: form,
        });
    }
}
