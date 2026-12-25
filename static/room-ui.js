function pad(value) {
    return String(value).padStart(2, "0");
}

function formatClock(total) {
    if (total < 0) {
        total = 0;
    }
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return pad(minutes) + ":" + pad(seconds);
}

const TIMER_RADIUS = 52;
const TIMER_CIRCUMFERENCE = 2 * Math.PI * TIMER_RADIUS;

function updateTimerRing(left, duration) {
    const progress = document.querySelector("#timer-progress");
    if (!progress || duration <= 0) {
        return;
    }

    const remain = Math.max(0, left) / duration;
    const elapsed = 1 - remain;
    progress.style.strokeDasharray = String(TIMER_CIRCUMFERENCE);
    progress.style.strokeDashoffset = String(TIMER_CIRCUMFERENCE * elapsed);
}

function formatLocal(ts) {
    const date = new Date(ts * 1000);
    const today = new Date();
    let label = pad(date.getHours()) + ":" + pad(date.getMinutes());
    if (date.toDateString() !== today.toDateString()) {
        label = "Next day " + label;
    }
    return label;
}

document.querySelectorAll(".local-time").forEach(function (node) {
    node.textContent = formatLocal(Number(node.dataset.ts));
});

const select = document.querySelector("#end-at");
if (select) {
    for (const option of select.options) {
        option.textContent = formatLocal(Number(option.value));
    }
}

const copyButton = document.querySelector("#copy-link");
if (copyButton) {
    copyButton.addEventListener("click", function () {
        navigator.clipboard.writeText(document.querySelector("#invite-link").href);
    });
}

const clockData = document.querySelector("#room-data");
if (clockData) {
    function tick() {
        const now = Math.floor(Date.now() / 1000);
        if (clockData.dataset.view === "lobby") {
            const left = Number(clockData.dataset.deadline) - now;
            const label = document.querySelector("#lobby-countdown");
            if (label) {
                label.textContent = formatClock(left);
            }
            if (left <= 0) {
                location.reload();
            }
        }
        if (clockData.dataset.view === "session") {
            const left = Number(clockData.dataset.timeLeft);
            const duration = Number(clockData.dataset.phaseDuration);
            const label = document.querySelector("#remaining-label");
            if (label) {
                label.textContent = formatClock(left);
            }
            updateTimerRing(left, duration);
            clockData.dataset.timeLeft = left - 1;
            if (left <= 0) {
                fetch("/r/" + clockData.dataset.invite + "/heartbeat", { method: "POST" }).then(function () {
                    location.reload();
                });
            }
        }
    }

    tick();
    setInterval(tick, 1000);
}
