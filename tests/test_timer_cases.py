"""Documented timer cases. Implement timer.py, then turn these into asserts.

AI: Cursor (Grok) copied the examples from study-room-plan.md into this file.
You should write the actual tests.

Run later with:
    python3 -m pytest tests/test_timer_cases.py
"""

# TODO: 60 total / 30 interval -> 1 break, 70 minutes including breaks.
# TODO: 20 total / 30 interval -> 0 breaks, one short focus round.
# TODO: 100 total / 30 interval -> 3 breaks, 130 minutes, last focus is 10 min.
# TODO: At the exact FOCUS -> BREAK second, phase is BREAK.
# TODO: At the exact BREAK -> FOCUS second, phase is FOCUS with no Ready.
# TODO: After the last focus second, phase is COMPLETED and no extra break.
# TODO: Host ends at 14:35 in the 100/30 example -> 30 minutes elapsed focus.
# TODO: Host ends at 15:25 in the 100/30 example -> 65 minutes elapsed focus.
# TODO: Next-day check with no early end settles at the original planned end.
