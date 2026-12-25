const roomData = document.querySelector("#room-data");

if (roomData && roomData.dataset.view !== "summary") {
    const invite = roomData.dataset.invite;
    const view = roomData.dataset.view;
    const profileId = Number(roomData.dataset.profile);
    let stopped = false;
    let timer = null;

    function renderMembers(members) {
        const list = document.querySelector("#member-list");
        if (!list || !members) {
            return;
        }

        list.innerHTML = "";
        for (const member of members) {
            const item = document.createElement("li");
            const swatch = document.createElement("span");
            swatch.className = "swatch";
            swatch.style.background = member.color;

            const name = document.createElement("span");
            name.className = "member-name";
            if (member.is_host) {
                name.classList.add("is-host");
            }
            if (member.profile_id === profileId) {
                name.classList.add("is-self");
            }
            name.textContent = member.name;

            const status = document.createElement("span");
            status.className = member.online ? "member-status is-online" : "member-status is-offline";
            status.textContent = member.online ? "online" : "offline";

            item.appendChild(swatch);
            item.appendChild(document.createTextNode(" "));
            item.appendChild(name);
            item.appendChild(document.createTextNode(" · "));
            item.appendChild(status);
            list.appendChild(item);
        }
    }

    async function beat() {
        if (stopped) {
            return;
        }

        const response = await fetch("/r/" + invite + "/heartbeat", { method: "POST" });
        if (response.status === 404 || response.status === 403) {
            stopped = true;
            if (timer !== null) {
                clearInterval(timer);
            }
            location.replace("/");
            return;
        }

        const payload = await response.json();
        if (payload.view !== view) {
            location.reload();
            return;
        }

        roomData.dataset.now = payload.server_now;
        if (payload.time_left !== undefined) {
            roomData.dataset.timeLeft = payload.time_left;
        }
        if (payload.phase_duration !== undefined) {
            roomData.dataset.phaseDuration = payload.phase_duration;
        }
        if (payload.round_index !== undefined) {
            roomData.dataset.roundIndex = payload.round_index;
        }
        if (payload.is_focus !== undefined) {
            roomData.dataset.isFocus = payload.is_focus ? "1" : "0";
        }

        renderMembers(payload.members);

        if (payload.garden) {
            roomData.dataset.garden = JSON.stringify(payload.garden);
            document.dispatchEvent(new CustomEvent("garden-update"));
        }

        const phase = document.querySelector("#phase-label");
        if (phase && payload.is_focus !== undefined) {
            const round = payload.round_index || roomData.dataset.roundIndex;
            phase.textContent = (payload.is_focus ? "Focus" : "Break") + " #" + round;
        }
    }

    beat();
    timer = setInterval(beat, 15000);
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) {
            beat();
        }
    });
    window.addEventListener("online", beat);
}
