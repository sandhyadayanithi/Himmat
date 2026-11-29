"""Add user-to-user contacts, user_devices, and persistent push notification lifecycle columns.

Revision ID: 0004_user_push_notifications
Revises: 0003_sync_alert_columns
Create Date: 2026-11-30
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0004_user_push_notifications"
down_revision: Union[str, None] = "0003_sync_alert_columns"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _get_existing_columns(bind, table_name: str) -> set[str]:
    inspector = sa.inspect(bind)
    if not inspector.has_table(table_name):
        return set()
    return {col["name"] for col in inspector.get_columns(table_name)}


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # 1. Extend emergency_contacts for user-to-user connections
    ec_cols = _get_existing_columns(bind, "emergency_contacts")
    if ec_cols:
        if "contact_user_id" not in ec_cols:
            op.add_column(
                "emergency_contacts",
                sa.Column("contact_user_id", sa.String(length=36), nullable=True),
            )
            op.create_index(
                "ix_emergency_contacts_contact_user_id",
                "emergency_contacts",
                ["contact_user_id"],
            )
        if "email" not in ec_cols:
            op.add_column(
                "emergency_contacts",
                sa.Column("email", sa.String(length=255), nullable=True),
            )
        # Allow phone to be nullable for email-linked user contacts
        op.alter_column(
            "emergency_contacts",
            "phone",
            existing_type=sa.String(length=32),
            nullable=True,
        )

    # 2. Create user_devices table for multi-device push token registration
    if not inspector.has_table("user_devices"):
        op.create_table(
            "user_devices",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "user_id",
                sa.String(length=36),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("platform", sa.String(length=24), nullable=False, server_default="android"),
            sa.Column("device_token", sa.String(length=512), nullable=False),
            sa.Column("appwrite_user_id", sa.String(length=64), nullable=False),
            sa.Column("appwrite_target_id", sa.String(length=64), nullable=False),
            sa.Column("device_label", sa.String(length=120), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_user_devices_user_id", "user_devices", ["user_id"])

    # 3. Extend emergency_notification_logs for recipient tracking, opened_at, acknowledged_at
    notif_cols = _get_existing_columns(bind, "emergency_notification_logs")
    if notif_cols:
        if "recipient_user_id" not in notif_cols:
            op.add_column(
                "emergency_notification_logs",
                sa.Column("recipient_user_id", sa.String(length=36), nullable=True),
            )
            op.create_index(
                "ix_emergency_notification_logs_recipient_user_id",
                "emergency_notification_logs",
                ["recipient_user_id"],
            )
        if "device_id" not in notif_cols:
            op.add_column(
                "emergency_notification_logs",
                sa.Column("device_id", sa.String(length=36), nullable=True),
            )
        if "opened_at" not in notif_cols:
            op.add_column(
                "emergency_notification_logs",
                sa.Column("opened_at", sa.DateTime(timezone=True), nullable=True),
            )
        if "acknowledged_at" not in notif_cols:
            op.add_column(
                "emergency_notification_logs",
                sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    notif_cols = _get_existing_columns(bind, "emergency_notification_logs")
    for col in ("acknowledged_at", "opened_at", "device_id", "recipient_user_id"):
        if col in notif_cols:
            op.drop_column("emergency_notification_logs", col)

    if inspector.has_table("user_devices"):
        op.drop_table("user_devices")

    ec_cols = _get_existing_columns(bind, "emergency_contacts")
    if "email" in ec_cols:
        op.drop_column("emergency_contacts", "email")
    if "contact_user_id" in ec_cols:
        op.drop_column("emergency_contacts", "contact_user_id")
