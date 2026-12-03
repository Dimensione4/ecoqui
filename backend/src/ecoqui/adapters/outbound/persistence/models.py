"""Modelli SQLAlchemy (solo persistenza). Il dominio non li conosce: vedi `mappers.py`."""

from __future__ import annotations

from datetime import datetime

from geoalchemy2 import Geography, WKBElement
from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Double,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

STATUSES = ("submitted", "verified", "in_progress", "cleaned", "closed", "rejected")


class Base(DeclarativeBase):
    pass


class ReportRow(Base):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    reporter_id: Mapped[str] = mapped_column(String(128), nullable=False)
    # Geography: le distanze sono in metri, senza proiettare a mano.
    location: Mapped[WKBElement] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    # Posizione PUBBLICA: il punto arrotondato a 5 decimali (~1 m), calcolato all'inserimento.
    # La ricerca pubblica filtra solo su questa colonna, mai su `location` (vedi la porta).
    location_public: Mapped[WKBElement] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    # Precisione del GPS in metri (opzionale), come comunicata dal dispositivo.
    accuracy_m: Mapped[float | None] = mapped_column(Double)
    municipality_code: Mapped[str | None] = mapped_column(String(6))
    photo_keys: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    # Classificazione (tutte NULL finché non c'è)
    category: Mapped[str | None] = mapped_column(String(16))
    confidence: Mapped[float | None] = mapped_column(Double)
    volume: Mapped[str | None] = mapped_column(String(16))
    packaging: Mapped[str | None] = mapped_column(String(16))
    model_version: Mapped[str | None] = mapped_column(String(200))
    summary: Mapped[str | None] = mapped_column(String(140))
    labels: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, server_default=text("'{}'::text[]")
    )
    by_human: Mapped[bool] = mapped_column(nullable=False, server_default=text("false"))

    confirmed_by: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, server_default=text("'{}'::text[]")
    )

    # Assegnatario (tutte NULL finché nessuno prende in carico)
    assignee_id: Mapped[str | None] = mapped_column(String(128))
    assignee_role: Mapped[str | None] = mapped_column(String(16))
    assignee_municipality_code: Mapped[str | None] = mapped_column(String(16))

    after_photo_key: Mapped[str | None] = mapped_column(Text)
    cleaned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    rejection_reason: Mapped[str | None] = mapped_column(Text)

    # Concorrenza ottimistica: ogni UPDATE avviene con `WHERE version = :letta`.
    version: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))

    __table_args__ = (
        Index("ix_reports_location_gist", "location", postgresql_using="gist"),
        Index("ix_reports_location_public_gist", "location_public", postgresql_using="gist"),
        Index("ix_reports_status", "status"),
        Index("ix_reports_municipality_code", "municipality_code"),
        Index("ix_reports_submitted_at", "submitted_at"),
        CheckConstraint(
            "status IN (" + ", ".join(f"'{s}'" for s in STATUSES) + ")", name="ck_reports_status"
        ),
        CheckConstraint(
            "confidence IS NULL OR (confidence >= 0 AND confidence <= 1)",
            name="ck_reports_confidence",
        ),
        CheckConstraint("version >= 0", name="ck_reports_version"),
        CheckConstraint(
            "accuracy_m IS NULL OR (accuracy_m > 0 AND accuracy_m <= 5000)",
            name="ck_reports_accuracy_m",
        ),
        CheckConstraint(
            "municipality_code IS NULL OR municipality_code ~ '^[0-9]{6}$'",
            name="ck_reports_municipality_code",
        ),
    )


class ProfileRow(Base):
    """Profilo pubblico (la "firma" di chi segnala). Una riga per utente, solo se l'ha impostato."""

    __tablename__ = "profiles"

    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    display_name: Mapped[str | None] = mapped_column(String(30))
    avatar: Mapped[str] = mapped_column(String(32), nullable=False, server_default="seedling")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
