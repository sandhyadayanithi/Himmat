"""Sync emergency_notification_logs and trusted_contacts columns with ORM models.

Revision ID: 0003_sync_alert_columns
Revises: 0002_initial_d3_tables
Create Date: 2026-11-29
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0003_sync_alert_columns"
down_revision: Union[str, None] = "0002_initial_d3_tables"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _get_existing_columns(bind, table_name: str) -> set[str]:
    inspector = sa.inspect(bind)
    if not inspector.has_table(table_name):
        return set()
    return {col["name"] for col in inspector.get_columns(table_name)}


def upgrade() -> None:
    bind = op.get_bind()

    # 1. Sync emergency_notification_logs
    notif_cols = _get_existing_columns(bind, "emergency_notification_logs")
    if notif_cols:
        if "provider_message_id" not in notif_cols:
            op.add_column(
                "emergency_notification_logs",
                sa.Column("provider_message_id", sa.String(length=128), nullable=True),
            )
            # Backfill provider_message_id from fcm_message_id for existing rows
            if "fcm_message_id" in notif_cols:
                op.execute(
                    "UPDATE emergency_notification_logs "
                    "SET provider_message_id = fcm_message_id "
                    "WHERE provider_message_id IS NULL AND fcm_message_id IS NOT NULL"
                )

        if "fcm_message_id" not in notif_cols:
            op.add_column(
                "emergency_notification_logs",
                sa.Column("fcm_message_id", sa.String(length=128), nullable=True),
            )

        # Widen channel from VARCHAR(16) to VARCHAR(32) to match ORM (e.g. APPWRITE_PUSH)
        op.alter_column(
            "emergency_notification_logs",
            "channel",
            existing_type=sa.String(length=16),
            type_=sa.String(length=32),
            existing_nullable=False,
        )

    # 2. Sync trusted_contacts
    contact_cols = _get_existing_columns(bind, "trusted_contacts")
    if contact_cols:
        if "push_target_id" not in contact_cols:
            op.add_column(
                "trusted_contacts",
                sa.Column("push_target_id", sa.String(length=255), nullable=True),
            )
        if "email" not in contact_cols:
            op.add_column(
                "trusted_contacts",
                sa.Column("email", sa.String(length=255), nullable=True),
            )


def downgrade() -> None:
    bind = op.get_bind()

    contact_cols = _get_existing_columns(bind, "trusted_contacts")
    if "email" in contact_cols:
        op.drop_column("trusted_contacts", "email")
    if "push_target_id" in contact_cols:
        op.drop_column("trusted_contacts", "push_target_id")

    notif_cols = _get_existing_columns(bind, "emergency_notification_logs")
    if notif_cols:
        op.alter_column(
            "emergency_notification_logs",
            "channel",
            existing_type=sa.String(length=32),
            type_=sa.String(length=16),
            existing_nullable=False,
        )
        if "provider_message_id" in notif_cols:
            op.drop_column("emergency_notification_logs", "provider_message_id")
