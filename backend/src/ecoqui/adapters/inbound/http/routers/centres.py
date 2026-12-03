"""Endpoint pubblico `/v1/collection-centres`: centri di raccolta vicini, con orari reali."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from ecoqui.adapters.inbound.http.deps import Deps, enforce_read_limit
from ecoqui.adapters.inbound.http.schemas import (
    CentreLocationOut,
    CentreSourceOut,
    CollectionCentreOut,
    CollectionCentresOut,
    MunicipalityOut,
    OpeningIntervalOut,
)
from ecoqui.application.use_cases.centres import (
    DEFAULT_RADIUS_M,
    CentreView,
    NearbyCentres,
)
from ecoqui.domain.geo.point import GeoPoint

router = APIRouter(prefix="/v1/collection-centres", tags=["centri di raccolta"])

# Dati che cambiano di rado e uguali per tutti: ok per cache condivise (CDN, proxy).
_CACHE = "public, max-age=600"
_HHMM = "%H:%M"


def _centre_out(view: CentreView) -> CollectionCentreOut:
    c = view.centre
    return CollectionCentreOut(
        id=c.id,
        name=c.name,
        municipality_name=c.municipality_name,
        address=c.address,
        location=CentreLocationOut(lat=c.location.lat, lon=c.location.lon),
        distance_m=view.distance_m,
        opening_hours=[
            OpeningIntervalOut(
                weekday=i.weekday, opens=i.opens.strftime(_HHMM), closes=i.closes.strftime(_HHMM)
            )
            for i in c.opening_hours
        ],
        opening_hours_raw=c.opening_hours_raw,
        open_now=view.open_now,
        source=CentreSourceOut(name=c.source_name, url=c.source_url),
        verified_on=c.verified_on,
    )


def to_centres_out(result: NearbyCentres) -> CollectionCentresOut:
    m = result.municipality
    return CollectionCentresOut(
        municipality=MunicipalityOut(code=m.code, name=m.name) if m is not None else None,
        centres=[_centre_out(v) for v in result.centres],
    )


@router.get("", response_model=CollectionCentresOut, dependencies=[Depends(enforce_read_limit)])
async def nearby_centres(
    response: Response,
    deps: Deps,
    lat: Annotated[float, Query(ge=-90, le=90)],
    lon: Annotated[float, Query(ge=-180, le=180)],
    radius_m: Annotated[float, Query(gt=0, description="Metri; limitato tra 1000 e 50000")] = (
        DEFAULT_RADIUS_M
    ),
) -> CollectionCentresOut:
    """Fino a 10 centri di raccolta vicini, dal più vicino, con orari e "aperto adesso"."""
    result = await deps.centres.nearby(GeoPoint(lat=lat, lon=lon), radius_m)
    response.headers["Cache-Control"] = _CACHE
    return to_centres_out(result)
