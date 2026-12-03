"""Posizione pubblica precisa (5 decimali, ~1 m) e precisione del GPS.

Decisione di prodotto: il pin della segnalazione è preciso per tutti. `location_public` resta
(è la colonna su cui filtra la ricerca) ma ora contiene il punto arrotondato a 5 decimali:
si ricalcola per le righe esistenti. Aggiunge `accuracy_m`, la precisione del GPS in metri
(opzionale, NULL per le segnalazioni già presenti).

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Come `GeoPoint.coarsened(n)`: (numeric -> arrotondamento commerciale; sulle coordinate in
# float la differenza con Python è al più nell'ultimo decimale, ~1 m con 5 decimali.)
_RECOMPUTE = """
UPDATE reports
SET location_public = ST_SetSRID(
    ST_MakePoint(
        round(ST_X(location::geometry)::numeric, {decimals})::double precision,
        round(ST_Y(location::geometry)::numeric, {decimals})::double precision
    ),
    4326
)::geography
"""


def upgrade() -> None:
    op.add_column("reports", sa.Column("accuracy_m", sa.Double(), nullable=True))
    op.create_check_constraint(
        "ck_reports_accuracy_m",
        "reports",
        "accuracy_m IS NULL OR (accuracy_m > 0 AND accuracy_m <= 5000)",
    )
    op.execute(_RECOMPUTE.format(decimals=5))


def downgrade() -> None:
    # Si torna alla precisione di ~100 m dello schema 0002.
    op.execute(_RECOMPUTE.format(decimals=3))
    op.drop_constraint("ck_reports_accuracy_m", "reports", type_="check")
    op.drop_column("reports", "accuracy_m")
