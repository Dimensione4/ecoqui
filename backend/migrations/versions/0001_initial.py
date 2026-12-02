"""Tabella delle segnalazioni, con indice spaziale.

Revision ID: 0001
Revises:
Create Date: 2026-12-02
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    op.create_table(
        "reports",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("reporter_id", sa.String(length=128), nullable=False),
        sa.Column(
            "location",
            geoalchemy2.Geography(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("photo_keys", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("category", sa.String(length=16)),
        sa.Column("confidence", sa.Double()),
        sa.Column("volume", sa.String(length=16)),
        sa.Column("packaging", sa.String(length=16)),
        sa.Column("model_version", sa.String(length=200)),
        sa.Column(
            "labels",
            postgresql.ARRAY(sa.Text()),
            server_default=sa.text("'{}'::text[]"),
            nullable=False,
        ),
        sa.Column("by_human", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "confirmed_by",
            postgresql.ARRAY(sa.Text()),
            server_default=sa.text("'{}'::text[]"),
            nullable=False,
        ),
        sa.Column("assignee_id", sa.String(length=128)),
        sa.Column("assignee_role", sa.String(length=16)),
        sa.Column("assignee_municipality_code", sa.String(length=16)),
        sa.Column("after_photo_key", sa.Text()),
        sa.Column("cleaned_at", sa.DateTime(timezone=True)),
        sa.Column("rejection_reason", sa.Text()),
        sa.Column("version", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.CheckConstraint(
            "status IN ('submitted', 'verified', 'in_progress', 'cleaned', 'closed', 'rejected')",
            name="ck_reports_status",
        ),
        sa.CheckConstraint(
            "confidence IS NULL OR (confidence >= 0 AND confidence <= 1)",
            name="ck_reports_confidence",
        ),
        sa.CheckConstraint("version >= 0", name="ck_reports_version"),
    )
    op.create_index(
        "ix_reports_location_gist", "reports", ["location"], postgresql_using="gist"
    )
    op.create_index("ix_reports_status", "reports", ["status"])


def downgrade() -> None:
    op.drop_index("ix_reports_status", table_name="reports")
    op.drop_index("ix_reports_location_gist", table_name="reports", postgresql_using="gist")
    op.drop_table("reports")
    # L'estensione PostGIS non viene rimossa: potrebbe servire ad altro.
