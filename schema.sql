CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invite_code TEXT NOT NULL UNIQUE,
    host_profile_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    selected_end_at INTEGER,
    started_at INTEGER,
    end_at INTEGER,
    timeline TEXT,
    room_seed INTEGER,
    FOREIGN KEY (host_profile_id) REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS room_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER NOT NULL,
    profile_id INTEGER NOT NULL,
    seat INTEGER NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    last_seen_at INTEGER NOT NULL,
    UNIQUE (room_id, profile_id),
    UNIQUE (room_id, color),
    UNIQUE (room_id, seat),
    FOREIGN KEY (room_id) REFERENCES rooms(id),
    FOREIGN KEY (profile_id) REFERENCES profiles(id)
);

CREATE TABLE IF NOT EXISTS snapshots (
    room_id INTEGER PRIMARY KEY,
    png_path TEXT NOT NULL,
    ended_at INTEGER NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms(id)
);
