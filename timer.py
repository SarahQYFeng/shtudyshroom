BREAK_TIME = 10 * 60
FOCUS_TIME = 45 * 60

def min_to_sec(minutes):
    return minutes * 60


def lobby_deadline(create_at):
    return create_at + 600


def default_setting(start_at):
    focus_round = 2
    break_round = 1
    end_at = start_at + FOCUS_TIME * focus_round + BREAK_TIME * break_round
    return focus_round, break_round, end_at


def cal_time_option(now):
    time_options = []
    first_option = now + 30 * 60

    while first_option % 300 != 0:
        first_option += 1

    last_option = first_option + 6 * 60 * 60
    option = first_option

    while option <= last_option:
        time_options.append(option)
        option += 300

    return time_options


def timeline(start_at, end_at):
    duration = end_at - start_at
    timetable = [0]
    n = 0

    while timetable[n] < duration:
        if n % 2 == 0:
            new_time = timetable[n] + FOCUS_TIME
        else:
            new_time = timetable[n] + BREAK_TIME

        if new_time < duration:
            timetable.append(new_time)
        else:
            timetable.append(duration)
        n += 1

    return timetable


def state(timetable, start_at, now):
    elapsed = now - start_at

    if elapsed >= timetable[-1]:
        return False, 0, 0

    for i in range(len(timetable) - 1):
        if timetable[i] <= elapsed < timetable[i + 1]:
            if i % 2 == 0:
                is_focus = True
            else:
                is_focus = False
            round_index = i // 2 + 1
            time_left = timetable[i + 1] - elapsed
            return is_focus, round_index, time_left
