"""Convert alert and notification timestamps to TIMESTAMPTZ (UTC).

Revision ID: 0006_timestamptz_utc_sos_alerts
Revises: 0005_unified_3state_lifecycle
Create Date: 2026-11-30
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0006_timestamptz_utc_sos_alerts"
down_revision: Union[str, None] = "0005_unified_3state_lifecycle"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()

    # Convert alert_events timestamps to TIMESTAMP WITH TIME ZONE (UTC)
    try:
        bind.execute(
            sa.text(
                """
                ALTER TABLE alert_events
                    ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC',
                    ALTER COLUMN resolved_at TYPE TIMESTAMP WITH TIME ZONE USING resolved_at AT TIME ZONE 'UTC';
                """
            )
        )
    except Exception as e:
        print(f"Notice: alert_events timestamptz conversion: {e}")

    # Convert emergency_notification_logs timestamps to TIMESTAMP WITH TIME ZONE (UTC)
    try:
        bind.execute(
            sa.text(
                """
                ALTER TABLE emergency_notification_logs
                    ALTER COLUMN sent_at TYPE TIMESTAMP WITH TIME ZONE USING sent_at AT TIME ZONE 'UTC',
                    ALTER COLUMN opened_at TYPE TIMESTAMP WITH TIME ZONE USING opened_at AT TIME ZONE 'UTC',
                    ALTER COLUMN acknowledged_at TYPE TIMESTAMP WITH TIME ZONE USING acknowledged_at AT TIME ZONE 'UTC';
                """
            )
        )
    except Exception as e:
        print(f"Notice: emergency_notification_logs timestamptz conversion: {e}")


def downgrade() -> None:
    bind = op.get_bind()
    try:
        bind.execute(
            sa.text(
                """
                ALTER TABLE alert_events
                    ALTER COLUMN created_at TYPE TIMESTAMP WITHOUT TIME ZONE,
                    ALTER COLUMN resolved_at TYPE TIMESTAMP WITHOUT TIME ZONE;
                ALTER TABLE emergency_notification_logs
                    ALTER COLUMN sent_at TYPE TIMESTAMP WITHOUT TIME ZONE,
                    ALTER COLUMN opened_at TYPE TIMESTAMP WITHOUT TIME ZONE,
                    ALTER COLUMN acknowledged_at TYPE TIMESTAMP WITHOUT TIME ZONE;
                """
            )
        )
    except Exception as e:
        print(f"Notice: downgrade error: {e}")
