"""Datetime serialization utilities ensuring standard ISO 8601 UTC representation."""

from datetime import datetime, timezone
from typing import Optional


def now_utc() -> datetime:
    """Return the current server timestamp in UTC with timezone awareness."""
    return datetime.now(timezone.utc)


def to_utc_iso(dt: Optional[datetime]) -> Optional[str]:
    """Format a datetime object as a standard ISO 8601 UTC string ending in 'Z'.

    If the datetime is naive (as returned from PostgreSQL TIMESTAMP WITHOUT TIME ZONE),
    it is treated as UTC since all alert timestamps are generated and stored in UTC.
    """
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)

    return dt.isoformat().replace("+00:00", "Z")
