import json
import sqlite3
import time
from pathlib import Path

from flask import Flask, jsonify, redirect, render_template, request, send_file, session
from flask_session import Session

from garden import FOCUS_TIME, build_garden
from helpers import (
    add_member,
    apology,
    complete_profile,
    create_profile,
    create_room,
    db,
    save_snapshot,
    write_transaction,
)
from timer import cal_time_option, default_setting, lobby_deadline, state, timeline


def current_phase_duration(marks, started_at, now):
    elapsed = now - started_at
    for i in range(len(marks) - 1):
        if marks[i] <= elapsed < marks[i + 1]:
            return marks[i + 1] - marks[i]


def format_duration(total_seconds):
    hours = total_seconds // 3600
    minutes = (total_seconds % 3600) // 60
    seconds = total_seconds % 60
    parts = []
    if hours > 0:
        parts.append(str(hours) + "h")
    if minutes > 0:
        parts.append(str(minutes) + "m")
    if seconds > 0:
        parts.append(str(seconds) + "s")
    return " ".join(parts)

# Configure application
app = Flask(__name__)
app.secret_key = "studyroom"
app.config["SESSION_PERMANENT"] = False
app.config["SESSION_TYPE"] = "filesystem"
app.config["TEMPLATES_AUTO_RELOAD"] = True
Session(app)

db_path = Path("studyroom.db")
db_path.touch(exist_ok=True)
with sqlite3.connect(db_path) as connection:
    connection.executescript(Path("schema.sql").read_text())
Path("snapshots").mkdir(exist_ok=True)


@app.after_request
def after_request(response):
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Expires"] = 0
    response.headers["Pragma"] = "no-cache"
    return response


def now_ts():
    return int(time.time())


def current_profile():
    token = request.cookies.get("identity")
    if not token:
        return None
    rows = db.execute("SELECT * FROM profiles WHERE token = ?", token)
    if not rows:
        return None
    return rows[0]


def set_identity(response, token):
    response.set_cookie(
        "identity",
        token,
        max_age=60 * 60 * 24 * 365,
        httponly=True,
        samesite="Lax",
    )
    return response


def require_profile(invite_code=None):
    profile = current_profile()
    if profile is None:
        profile = create_profile()
        if invite_code:
            session["invite_code"] = invite_code
        else:
            session.pop("invite_code", None)
        response = redirect("/welcome")
        return set_identity(response, profile["token"])

    if profile["completed"] == 0:
        if invite_code:
            session["invite_code"] = invite_code
        return redirect("/welcome")

    return profile


def load_room(invite_code):
    rows = db.execute("SELECT * FROM rooms WHERE invite_code = ?", invite_code)
    if not rows:
        return None
    return rows[0]


def room_members(room_id):
    return db.execute(
        "SELECT * FROM room_members WHERE room_id = ? ORDER BY seat",
        room_id,
    )


def is_member(room_id, profile_id):
    rows = db.execute(
        "SELECT * FROM room_members WHERE room_id = ? AND profile_id = ?",
        room_id,
        profile_id,
    )
    return len(rows) == 1


def start_room(room, start_at):
    if room["started_at"] is not None:
        return load_room(room["invite_code"])

    if room["selected_end_at"] is not None:
        end_at = room["selected_end_at"]
    else:
        end_at = default_setting(start_at)[2]

    marks = timeline(start_at, end_at)
    seed = now_ts() + room["id"]
    db.execute(
        """
        UPDATE rooms
        SET started_at = ?, end_at = ?, timeline = ?, room_seed = ?
        WHERE id = ? AND started_at IS NULL
        """,
        start_at,
        end_at,
        json.dumps(marks),
        seed,
        room["id"],
    )
    members = room_members(room["id"])
    for member in members:
        profile = db.execute("SELECT name FROM profiles WHERE id = ?", member["profile_id"])[0]
        db.execute(
            "UPDATE room_members SET name = ? WHERE id = ?",
            profile["name"],
            member["id"],
        )
    return load_room(room["invite_code"])


def refresh_room(room):
    now = now_ts()
    if room["started_at"] is None and now >= lobby_deadline(room["created_at"]):
        room = start_room(room, lobby_deadline(room["created_at"]))
    return room


def elapsed_focus(marks, elapsed):
    total = 0
    for i in range(0, len(marks) - 1, 2):
        start = marks[i]
        end = marks[i + 1]
        if elapsed >= end:
            total += end - start
        elif elapsed > start:
            total += elapsed - start
    return total


def garden_for(room, now):
    marks = json.loads(room["timeline"])
    elapsed = now - room["started_at"]
    if elapsed > marks[-1]:
        elapsed = marks[-1]
    members = room_members(room["id"])
    garden_members = [{"seat": m["seat"], "display_id": m["name"], "color": m["color"]} for m in members]
    return build_garden(
        garden_members,
        room["room_seed"],
        1,
        FOCUS_TIME,
        elapsed_focus(marks, elapsed),
    )


def member_payload(room, now):
    members = []
    for member in room_members(room["id"]):
        online = now - member["last_seen_at"] < 300
        members.append({
            "profile_id": member["profile_id"],
            "name": member["name"],
            "color": member["color"],
            "seat": member["seat"],
            "online": online,
            "is_host": member["profile_id"] == room["host_profile_id"],
        })
    return members


def room_view(room, now):
    if room["started_at"] is None:
        return "lobby"
    if now >= room["end_at"]:
        return "summary"
    return "session"


def current_room(profile_id):
    rooms = db.execute(
        """
        SELECT rooms.*
        FROM rooms
        JOIN room_members ON room_members.room_id = rooms.id
        WHERE room_members.profile_id = ?
        ORDER BY rooms.id DESC
        """,
        profile_id,
    )
    now = now_ts()
    for room in rooms:
        room = refresh_room(room)
        if room_view(room, now) != "summary":
            return room
    return None


@app.route("/")
def index():
    profile = require_profile()
    if not isinstance(profile, dict):
        return profile

    now = now_ts()
    active_room = current_room(profile["id"])
    rooms = db.execute(
        """
        SELECT rooms.*
        FROM rooms
        JOIN room_members ON room_members.room_id = rooms.id
        WHERE room_members.profile_id = ?
        ORDER BY rooms.id DESC
        """,
        profile["id"],
    )
    pending_rooms = []
    for room in rooms:
        room = refresh_room(room)
        view = room_view(room, now)
        if view == "summary":
            snapshot = db.execute("SELECT * FROM snapshots WHERE room_id = ?", room["id"])
            if not snapshot:
                pending_rooms.append(room)

    snapshots = db.execute(
        """
        SELECT rooms.invite_code,
               rooms.started_at,
               snapshots.ended_at,
               snapshots.ended_at - rooms.started_at AS duration_seconds
        FROM snapshots
        JOIN rooms ON rooms.id = snapshots.room_id
        JOIN room_members ON room_members.room_id = rooms.id
        WHERE room_members.profile_id = ?
        ORDER BY snapshots.ended_at DESC, rooms.id DESC
        LIMIT 3
        """,
        profile["id"],
    )
    snapshot_cards = []
    for snapshot in snapshots:
        snapshot_cards.append({
            "invite_code": snapshot["invite_code"],
            "started_at": snapshot["started_at"],
            "duration_label": format_duration(snapshot["duration_seconds"]),
        })
    return render_template(
        "index.html",
        profile=profile,
        active_room=active_room,
        pending_rooms=pending_rooms,
        snapshots=snapshot_cards,
    )


@app.route("/welcome", methods=["GET", "POST"])
def welcome():
    profile = current_profile()
    if profile is None:
        return redirect("/")
    if profile["completed"] == 1:
        return redirect("/")

    if request.method == "POST":
        complete_profile(profile["id"], request.form.get("name", ""))
        invite_code = session.pop("invite_code", None)
        if invite_code:
            return redirect("/r/" + invite_code)
        return redirect("/")

    return render_template("welcome.html", profile=profile)


@app.route("/rooms", methods=["POST"])
def rooms():
    profile = require_profile()
    if not isinstance(profile, dict):
        return profile
    with write_transaction():
        active_room = current_room(profile["id"])
        if active_room is not None:
            invite_code = active_room["invite_code"]
        else:
            invite_code = create_room(profile["id"])
    return redirect("/r/" + invite_code)


@app.route("/r/<invite_code>/settings", methods=["POST"])
def settings(invite_code):
    profile = require_profile(invite_code)
    if not isinstance(profile, dict):
        return profile

    room = load_room(invite_code)
    if room is None:
        return apology("Room not found", 404)
    room = refresh_room(room)
    if room["started_at"] is not None:
        return apology("Lobby is closed")
    if profile["id"] != room["host_profile_id"]:
        return apology("Only the host can set the end time")

    end_at = int(request.form.get("end_at"))
    db.execute("UPDATE rooms SET selected_end_at = ? WHERE id = ?", end_at, room["id"])
    return redirect("/r/" + invite_code)


@app.route("/r/<invite_code>/start", methods=["POST"])
def start(invite_code):
    profile = require_profile(invite_code)
    if not isinstance(profile, dict):
        return profile

    room = load_room(invite_code)
    if room is None:
        return apology("Room not found", 404)
    room = refresh_room(room)
    if profile["id"] != room["host_profile_id"]:
        return apology("Only the host can start")
    if room["started_at"] is not None:
        return redirect("/r/" + invite_code)
    if room["selected_end_at"] is None:
        return apology("Choose an end time first")
    if now_ts() >= lobby_deadline(room["created_at"]):
        return redirect("/r/" + invite_code)

    start_room(room, now_ts())
    return redirect("/r/" + invite_code)


@app.route("/r/<invite_code>/exit", methods=["POST"])
def exit_room(invite_code):
    profile = require_profile(invite_code)
    if not isinstance(profile, dict):
        return profile

    room = load_room(invite_code)
    if room is None:
        return apology("Room not found", 404)
    if not is_member(room["id"], profile["id"]):
        return apology("Only original members can enter")

    with write_transaction():
        room = load_room(invite_code)
        if room is None:
            return redirect("/")
        room = refresh_room(room)
        if room["started_at"] is not None:
            return redirect("/r/" + invite_code)
        if not is_member(room["id"], profile["id"]):
            return redirect("/")
        if profile["id"] == room["host_profile_id"]:
            db.execute("DELETE FROM room_members WHERE room_id = ?", room["id"])
            db.execute(
                "DELETE FROM rooms WHERE id = ? AND started_at IS NULL",
                room["id"],
            )
        else:
            db.execute(
                "DELETE FROM room_members WHERE room_id = ? AND profile_id = ?",
                room["id"],
                profile["id"],
            )
    return redirect("/")


@app.route("/r/<invite_code>")
def room(invite_code):
    profile = require_profile(invite_code)
    if not isinstance(profile, dict):
        return profile

    room = load_room(invite_code)
    if room is None:
        return apology("Room not found", 404)

    room = refresh_room(room)
    now = now_ts()
    view = room_view(room, now)

    if view == "lobby":
        with write_transaction():
            room = load_room(invite_code)
            if room is None:
                return apology("Room not found", 404)
            room = refresh_room(room)
            now = now_ts()
            view = room_view(room, now)
            if view == "lobby":
                active_room = current_room(profile["id"])
                if active_room is not None and active_room["id"] != room["id"]:
                    return apology(
                        "You're already in a room.",
                        403,
                        return_url="/r/" + active_room["invite_code"],
                    )
                member = add_member(room, profile)
                if member is None:
                    return apology("This room is full")
                db.execute(
                    "UPDATE room_members SET last_seen_at = ? WHERE room_id = ? AND profile_id = ?",
                    now,
                    room["id"],
                    profile["id"],
                )
        if view != "lobby":
            return redirect("/r/" + invite_code)
        options = cal_time_option(now)
        return render_template(
            "room.html",
            view="lobby",
            invite_code=invite_code,
            room=room,
            members=member_payload(room, now),
            profile=profile,
            options=options,
            deadline=lobby_deadline(room["created_at"]),
            garden={"plots": []},
            server_now=now,
            is_focus=True,
            round_index=1,
            time_left=0,
            phase_duration=0,
            has_snapshot=False,
        )

    if not is_member(room["id"], profile["id"]):
        return apology("Only original members can enter")

    db.execute(
        "UPDATE room_members SET last_seen_at = ? WHERE room_id = ? AND profile_id = ?",
        now,
        room["id"],
        profile["id"],
    )

    marks = json.loads(room["timeline"])
    is_focus, round_index, time_left = state(marks, room["started_at"], now)
    snapshot = db.execute("SELECT * FROM snapshots WHERE room_id = ?", room["id"])
    return render_template(
        "room.html",
        view=view,
        invite_code=invite_code,
        room=room,
        members=member_payload(room, now),
        profile=profile,
        options=[],
        deadline=lobby_deadline(room["created_at"]),
        garden=garden_for(room, now),
        server_now=now,
        is_focus=is_focus,
        round_index=round_index,
        time_left=time_left,
        phase_duration=current_phase_duration(marks, room["started_at"], now) if view == "session" else 0,
        has_snapshot=bool(snapshot),
    )


@app.route("/r/<invite_code>/heartbeat", methods=["POST"])
def heartbeat(invite_code):
    profile = current_profile()
    if profile is None or profile["completed"] == 0:
        return jsonify({"error": "login"}), 403

    room = load_room(invite_code)
    if room is None:
        return jsonify({"error": "missing"}), 404

    room = refresh_room(room)
    now = now_ts()
    if not is_member(room["id"], profile["id"]):
        return jsonify({"error": "forbidden"}), 403

    db.execute(
        "UPDATE room_members SET last_seen_at = ? WHERE room_id = ? AND profile_id = ?",
        now,
        room["id"],
        profile["id"],
    )

    view = room_view(room, now)
    payload = {
        "view": view,
        "server_now": now,
        "members": member_payload(room, now),
        "deadline": lobby_deadline(room["created_at"]),
        "selected_end_at": room["selected_end_at"],
    }
    if view == "session":
        marks = json.loads(room["timeline"])
        is_focus, round_index, time_left = state(marks, room["started_at"], now)
        payload["is_focus"] = is_focus
        payload["round_index"] = round_index
        payload["time_left"] = time_left
        payload["phase_duration"] = current_phase_duration(marks, room["started_at"], now)
        payload["garden"] = garden_for(room, now)
    if view == "summary":
        payload["garden"] = garden_for(room, now)
        snapshot = db.execute("SELECT * FROM snapshots WHERE room_id = ?", room["id"])
        payload["has_snapshot"] = bool(snapshot)
    return jsonify(payload)


@app.route("/r/<invite_code>/snapshot.png", methods=["GET", "POST"])
def snapshot_png(invite_code):
    profile = current_profile()
    if profile is None or profile["completed"] == 0:
        return apology("Please open the room first", 403)

    room = load_room(invite_code)
    if room is None:
        return apology("Room not found", 404)
    room = refresh_room(room)
    if not is_member(room["id"], profile["id"]):
        return apology("Only original members can use this snapshot", 403)
    if room["started_at"] is None or now_ts() < room["end_at"]:
        return apology("The room has not finished")

    if request.method == "POST":
        png = request.files.get("png")
        if png:
            save_snapshot(room["id"], png.read(), room["end_at"])
        snapshot = db.execute("SELECT * FROM snapshots WHERE room_id = ?", room["id"])
        if snapshot:
            return jsonify({"ok": True})
        return apology("Missing image")

    snapshot = db.execute("SELECT * FROM snapshots WHERE room_id = ?", room["id"])
    if not snapshot:
        return apology("Snapshot is not ready", 404)
    return send_file(snapshot[0]["png_path"], mimetype="image/png")


@app.route("/preview")
def preview():
    return render_template("preview.html")


@app.route("/credits")
def credits():
    return render_template("credits.html")
