"""Profili pubblici di chi segnala e frase di sintesi della classificazione.

Aggiunge la tabella `profiles` (nome facoltativo e avatar, la "firma" sulle segnalazioni) e la
colonna `reports.summary` (una frase dell'AI su cosa si vede, NULL per le righe esistenti).

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "profiles",
        sa.Column("user_id", sa.String(length=128), primary_key=True),
        sa.Column("display_name", sa.String(length=30), nullable=True),
        sa.Column("avatar", sa.String(length=32), nullable=False, server_default="seedling"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.add_column("reports", sa.Column("summary", sa.String(length=140), nullable=True))


def downgrade() -> None:
    op.drop_column("reports", "summary")
    op.drop_table("profiles")
