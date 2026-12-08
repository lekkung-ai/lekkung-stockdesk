"""
set_calendar.py - SET trading days for Python scripts, read from lib/setHolidays.ts (the one holiday list
in this repo; data_engine health_check H17 keeps it equal to data_engine tools/core/set_holidays.py).

Trading day = Monday-Friday and not in HOLIDAYS[year] (MM-DD) or SPECIAL (YYYY-MM-DD).

The .ts file is read strictly: every year in REQUIRED_YEARS must be there with at least one date, and
SPECIAL must be found. Anything else -> (None, reason); callers then keep their old behaviour (no
holiday filtering) and print a ::warning:: - never a guess, never a holiday list of our own.

    cal, problem = load_set_calendar()
    if cal: cal.is_trading_day('2026-12-07')   # False (ชดเชยวันคล้ายวันพระบรมราชสมภพ ร.9)
"""

import os
import re
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_PATH = os.path.join(ROOT, 'lib', 'setHolidays.ts')
REQUIRED_YEARS = (2026, 2027)

_HOLIDAYS_BLOCK = re.compile(r'const\s+HOLIDAYS\b[^=]*=\s*\{(.*?)\n\};', re.S)
_YEAR_BLOCK = re.compile(r'(\d{4})\s*:\s*\[(.*?)\]', re.S)
_SPECIAL = re.compile(r'const\s+SPECIAL\b[^=]*=\s*\[(.*?)\]', re.S)
_MMDD = re.compile(r"'(\d{2}-\d{2})'")
_ISO = re.compile(r"'(\d{4}-\d{2}-\d{2})'")


def _strip_comments(src):
    return re.sub(r'//[^\n]*', '', src)


class SetCalendar:
    def __init__(self, holidays):
        self.holidays = frozenset(holidays)  # 'YYYY-MM-DD'

    def is_holiday(self, iso):
        return iso in self.holidays

    def is_trading_day(self, iso):
        return date.fromisoformat(iso).weekday() < 5 and iso not in self.holidays


def parse_set_holidays_ts(src, required_years=REQUIRED_YEARS):
    """-> (set of 'YYYY-MM-DD', None) or (None, reason)."""
    src = _strip_comments(src or '')
    m = _HOLIDAYS_BLOCK.search(src)
    if not m:
        return None, 'HOLIDAYS block not found'
    days = set()
    years = {}
    for y, body in _YEAR_BLOCK.findall(m.group(1)):
        years[int(y)] = [f'{y}-{mmdd}' for mmdd in _MMDD.findall(body)]
    missing = [y for y in required_years if not years.get(y)]
    if missing:
        return None, f'no holidays for year(s) {", ".join(map(str, missing))}'
    sp = _SPECIAL.search(src)
    if not sp:
        return None, 'SPECIAL list not found'
    for lst in years.values():
        days.update(lst)
    days.update(_ISO.findall(sp.group(1)))
    for d in days:
        try:
            date.fromisoformat(d)
        except ValueError:
            return None, f'bad date {d}'
    return days, None


def load_set_calendar(path=DEFAULT_PATH, required_years=REQUIRED_YEARS):
    """-> (SetCalendar, None) or (None, reason)."""
    try:
        with open(path, encoding='utf-8') as f:
            src = f.read()
    except OSError as e:
        return None, f'cannot read {path}: {e.__class__.__name__}'
    days, problem = parse_set_holidays_ts(src, required_years)
    if days is None:
        return None, f'{os.path.basename(path)}: {problem}'
    return SetCalendar(days), None
