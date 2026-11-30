"""Add resolved_by_user_id and normalize alert_events to unified 3-state lifecycle.

Revision ID: 0005_unified_3state_lifecycle
Revises: 0004_user_push_notifications
Create Date: 2026-11-30
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0005_unified_3state_lifecycle"
down_revision: Union[str, None] = "0004_user_push_notifications"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _get_existing_columns(bind, table_name: str) -> set[str]:
    inspector = sa.inspect(bind)
    if not inspector.has_table(table_name):
        return set()
    return {col["name"] for col in inspector.get_columns(table_name)}


def upgrade() -> None:
    bind = op.get_bind()

    # 1. Add resolved_by_user_id column to alert_events
    cols = _get_existing_columns(bind, "alert_events")
    if cols and "resolved_by_user_id" not in cols:
        op.add_column(
            "alert_events",
            sa.Column("resolved_by_user_id", sa.String(length=64), nullable=True),
        )

    # 2. Normalize legacy alert_events statuses into the 3 primary states
    # UNACKNOWLEDGED, ACKNOWLEDGED, RESOLVED (preserving NO_CONTACTS)
    try:
        bind.execute(
            sa.text(
                """
                UPDATE alert_events
                SET status = 'ACKNOWLEDGED'
                WHERE status NOT IN ('RESOLVED', 'NO_CONTACTS')
                  AND id IN (
                    SELECT DISTINCT alert_id
                    FROM emergency_notification_logs
                    WHERE status = 'ACKNOWLEDGED'
                  );
                """
            )
        )
        bind.execute(
            sa.text(
                """
                UPDATE alert_events
                SET status = 'UNACKNOWLEDGED'
                WHERE status NOT IN ('RESOLVED', 'ACKNOWLEDGED', 'NO_CONTACTS');
                """
            )
        )
    except Exception as exc:
        print(f"Warning: normalization script skipped: {exc}")


def downgrade() -> None:
    bind = op.get_bind()
    cols = _get_existing_columns(bind, "alert_events")
    if cols and "resolved_by_user_id" in cols:
        op.drop_column("alert_events", "resolved_by_user_id")
