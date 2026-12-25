import json
import random
import secrets
import time
from contextlib import contextmanager
from pathlib import Path

from cs50 import SQL
from flask import render_template

PROFILE_COLORS = [
    "#EF7565",
    "#F3A66A",
    "#F2CE65",
    "#68C9AC",
    "#79BCE8",
    "#AB8DDB",
    "#EC9DB7",
    "#AE806B",
]

Path("studyroom.db").touch(exist_ok=True)
db = SQL("sqlite:///studyroom.db")

_names_path = Path(__file__).resolve().parent / "display_names.json"
with _names_path.open() as names_file:
    DISPLAY_NAMES = json.load(names_file)


def apology(message, code=400, return_url=None):
    return render_template(
        "apology.html",
        message=message,
        code=code,
        return_url=return_url,
    ), code


@contextmanager
def write_transaction():
    db.execute("BEGIN IMMEDIATE")
    try:
        yield
        db.execute("COMMIT")
    except Exception:
        try:
            db.execute("ROLLBACK")
        except Exception:
            pass
        raise
    finally:
        db._autocommit = True


def new_token():
    """Return an unpredictable token for identity cookies or invite links."""
    return secrets.token_urlsafe(24)


def default_display_name():
    adjective = random.choice(DISPLAY_NAMES["adjectives"]).capitalize()
    mushroom = random.choice(DISPLAY_NAMES["mushrooms"]).capitalize()
    return adjective + " " + mushroom


def create_profile():
    token = new_token()
    name = default_display_name()
    color = random.choice(PROFILE_COLORS)
    created_at = int(time.time())
    profile_id = db.execute(
        "INSERT INTO profiles (token, name, color, completed, created_at) VALUES (?, ?, ?, 0, ?)",
        token,
        name,
        color,
        created_at,
    )
    return db.execute("SELECT * FROM profiles WHERE id = ?", profile_id)[0]


def complete_profile(profile_id, typed_name):
    name = typed_name.strip()
    if name:
        db.execute(
            "UPDATE profiles SET name = ?, completed = 1 WHERE id = ?",
            name,
            profile_id,
        )
    else:
        db.execute("UPDATE profiles SET completed = 1 WHERE id = ?", profile_id)


def create_room(host_profile_id):
    host = db.execute("SELECT * FROM profiles WHERE id = ?", host_profile_id)[0]
    created_at = int(time.time())

    while True:
        invite_code = new_token()
        taken = db.execute("SELECT id FROM rooms WHERE invite_code = ?", invite_code)
        if not taken:
            break

    room_id = db.execute(
        "INSERT INTO rooms (invite_code, host_profile_id, created_at) VALUES (?, ?, ?)",
        invite_code,
        host_profile_id,
        created_at,
    )
    db.execute(
        "INSERT INTO room_members (room_id, profile_id, seat, name, color, last_seen_at) VALUES (?, ?, 1, ?, ?, ?)",
        room_id,
        host_profile_id,
        host["name"],
        host["color"],
        created_at,
    )
    return invite_code


def add_member(room, profile):
    members = db.execute(
        "SELECT * FROM room_members WHERE room_id = ? ORDER BY seat",
        room["id"],
    )
    for member in members:
        if member["profile_id"] == profile["id"]:
            return member

    if room["started_at"] is not None:
        return None
    if len(members) >= 4:
        return None

    used = [member["color"] for member in members]
    color = profile["color"]
    if color in used:
        unused = [item for item in PROFILE_COLORS if item not in used]
        color = random.choice(unused)

    used_seats = [member["seat"] for member in members]
    seat = None
    for candidate in range(1, 5):
        if candidate not in used_seats:
            seat = candidate
            break
    if seat is None:
        return None

    now = int(time.time())
    db.execute(
        "INSERT INTO room_members (room_id, profile_id, seat, name, color, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)",
        room["id"],
        profile["id"],
        seat,
        profile["name"],
        color,
        now,
    )
    return db.execute(
        "SELECT * FROM room_members WHERE room_id = ? AND profile_id = ?",
        room["id"],
        profile["id"],
    )[0]


def save_snapshot(room_id, png_bytes, ended_at):
    existing = db.execute("SELECT * FROM snapshots WHERE room_id = ?", room_id)
    if existing:
        return existing[0]

    folder = Path("snapshots")
    folder.mkdir(exist_ok=True)
    png_path = str(folder / f"{room_id}.png")
    Path(png_path).write_bytes(png_bytes)
    db.execute(
        "INSERT INTO snapshots (room_id, png_path, ended_at) VALUES (?, ?, ?)",
        room_id,
        png_path,
        ended_at,
    )
    return db.execute("SELECT * FROM snapshots WHERE room_id = ?", room_id)[0]
