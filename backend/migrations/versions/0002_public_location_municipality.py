"""Posizione pubblica arrotondata e Comune di competenza.

Aggiunge `location_public` (il punto arrotondato a 3 decimali, ~100 m, su cui filtra la ricerca
pubblica) e `municipality_code` (ISTAT). Le righe esistenti ricevono `location_public` con un
backfill; il loro `municipality_code` resta NULL (il Comune non era registrato: si assegna a mano).

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-02
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Arrotonda a 3 decimali come `GeoPoint.coarsened(3)`. (numeric -> arrotondamento commerciale;
# sulle coordinate in float la differenza con Python è al più nell'ultimo decimale, ~1 m.)
_BACKFILL = """
UPDATE reports
SET location_public = ST_SetSRID(
    ST_MakePoint(
        round(ST_X(location::geometry)::numeric, 3)::double precision,
        round(ST_Y(location::geometry)::numeric, 3)::double precision
    ),
    4326
)::geography
"""


def upgrade() -> None:
    op.add_column(
        "reports",
        sa.Column(
            "location_public",
            geoalchemy2.Geography(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=True,  # NOT NULL dopo il backfill
        ),
    )
    op.add_column("reports", sa.Column("municipality_code", sa.String(length=6), nullable=True))

    op.execute(_BACKFILL)
    op.alter_column("reports", "location_public", nullable=False)

    op.create_check_constraint(
        "ck_reports_municipality_code",
        "reports",
        "municipality_code IS NULL OR municipality_code ~ '^[0-9]{6}$'",
    )
    op.create_index(
        "ix_reports_location_public_gist",
        "reports",
        ["location_public"],
        postgresql_using="gist",
    )
    op.create_index("ix_reports_municipality_code", "reports", ["municipality_code"])
    op.create_index("ix_reports_submitted_at", "reports", ["submitted_at"])


def downgrade() -> None:
    op.drop_index("ix_reports_submitted_at", table_name="reports")
    op.drop_index("ix_reports_municipality_code", table_name="reports")
    op.drop_index("ix_reports_location_public_gist", table_name="reports", postgresql_using="gist")
    op.drop_constraint("ck_reports_municipality_code", "reports", type_="check")
    op.drop_column("reports", "municipality_code")
    op.drop_column("reports", "location_public")
