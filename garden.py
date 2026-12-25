import math
import random

PLOT_SIZE = 4.0
MAX_MUSHROOMS_PER_PLOT = 12
FOCUS_TIME = 45 * 60
MODEL_IDS = (
    "mushroom-03",
    "mushroom-04",
    "mushroom-05",
    "mushroom-06",
    "mushroom-08",
)


GROWTH = {
    "mushroom-03": 0.72,
    "mushroom-05": 0.88,
    "mushroom-06": 1.00,
    "mushroom-04": 1.12,
    "mushroom-08": 1.45,
}
SPROUT_SCALE = 0.22
SPOT_MARGIN = 0.55
ROOM_COLORS = {
    "red": "#EF7565",
    "orange": "#F3A66A",
    "yellow": "#F2CE65",
    "mint": "#68C9AC",
    "blue": "#79BCE8",
    "purple": "#AB8DDB",
    "pink": "#EC9DB7",
    "brown": "#AE806B",
}


def plot_count(elapsed_focus_seconds, focus_length_seconds):
    if elapsed_focus_seconds <= 0:
        return 1

    plots = elapsed_focus_seconds // focus_length_seconds
    if elapsed_focus_seconds % focus_length_seconds != 0:
        plots += 1
    return plots


def plot_origins(count):
    origins = []
    for index in range(count):
        group = index // 4
        local = index % 4
        x = group * 2 * PLOT_SIZE + (local % 2) * PLOT_SIZE
        z = (local // 2) * PLOT_SIZE
        origins.append({"index": index, "x": x, "z": z})
    return origins


def plot_seed(room_seed, plot_index, generation_version):
    return room_seed + plot_index * 1000 + generation_version


def growth_scale(model, progress):
    mature = GROWTH[model]
    return SPROUT_SCALE + (mature - SPROUT_SCALE) * progress


def layout_spots(rng, size, count):
    margin = SPOT_MARGIN
    span = size - 2 * margin
    spots = []
    for index in range(count):
        best = None
        best_score = -1
        for _candidate in range(40):
            x = margin + rng.random() * span
            z = margin + rng.random() * span
            if spots:
                score = min(math.hypot(x - sx, z - sz) for sx, sz in spots)
            else:
                score = 1 if index == 0 else 0
            if score > best_score:
                best_score = score
                best = (x, z)
        spots.append(best)
    return spots


def model_lineup(rng):
    lineup = list(MODEL_IDS)
    rng.shuffle(lineup)
    while len(lineup) < MAX_MUSHROOMS_PER_PLOT:
        lineup.append(MODEL_IDS[rng.randrange(len(MODEL_IDS))])
    return lineup


def build_garden(members, room_seed, generation_version, focus_length_seconds, elapsed_focus_seconds):
    count = plot_count(elapsed_focus_seconds, focus_length_seconds)
    plots = []

    for origin in plot_origins(count):
        plot_index = origin["index"]
        plot_focus = elapsed_focus_seconds - plot_index * focus_length_seconds
        if plot_focus > focus_length_seconds:
            plot_focus = focus_length_seconds
        if plot_focus < 0:
            plot_focus = 0

        rng = random.Random(plot_seed(room_seed, plot_index, generation_version))
        member_count = len(members)
        mushroom_count = member_count + int((MAX_MUSHROOMS_PER_PLOT - member_count) * plot_focus / focus_length_seconds)
        if mushroom_count > MAX_MUSHROOMS_PER_PLOT:
            mushroom_count = MAX_MUSHROOMS_PER_PLOT
        if mushroom_count < member_count:
            mushroom_count = member_count

        progress = 0
        if focus_length_seconds > 0:
            progress = plot_focus / focus_length_seconds
        spots = layout_spots(rng, PLOT_SIZE, MAX_MUSHROOMS_PER_PLOT)
        models = model_lineup(rng)

        mushrooms = []
        for i in range(mushroom_count):
            owner = members[i % member_count]
            model = models[i]
            grow = growth_scale(model, progress)
            mushrooms.append({
                "model": model,
                "color": owner["color"],
                "x": spots[i][0],
                "z": spots[i][1],
                "rotation": rng.random() * 6.28,
                "stem_scale": grow,
                "cap_scale": grow,
            })

        plots.append({
            "index": plot_index,
            "x": origin["x"],
            "z": origin["z"],
            "size": PLOT_SIZE,
            "mushrooms": mushrooms,
        })

    return {"plots": plots, "room_seed": room_seed}
