# syntax=docker/dockerfile:1.7
# Immagine di produzione dell'API Ecoqui. Build:  docker build -t ecoqui-api backend/
# Extra opzionali: --build-arg UV_EXTRAS="--extra ai --extra heic"  (default: solo AI)

# ── stadio 1: installa le dipendenze in un venv con uv ─────────────────────
FROM python:3.13-slim-bookworm AS builder

COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/opt/venv

ARG UV_EXTRAS="--extra ai"
WORKDIR /app

# Strato delle dipendenze: si ricostruisce solo se cambiano pyproject/lock.
# (Quando uv.lock sarà nel repo, aggiungere --locked per build riproducibili.)
COPY pyproject.toml uv.lock* ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --no-dev --no-install-project ${UV_EXTRAS}

# Poi il progetto, installato come pacchetto (non editabile) nel venv.
COPY README.md ./
COPY src ./src
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --no-dev --no-editable ${UV_EXTRAS}

# ── stadio 2: runtime minimo, utente non root ──────────────────────────────
FROM python:3.13-slim-bookworm AS runtime

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    ECOQUI_APP_ENV=prod \
    ECOQUI_STORAGE_DIR=/data/photos

RUN groupadd --system --gid 10001 ecoqui \
 && useradd --system --uid 10001 --gid ecoqui --no-create-home --shell /usr/sbin/nologin ecoqui \
 && install -d -o ecoqui -g ecoqui -m 0750 /data/photos

COPY --from=builder /opt/venv /opt/venv
WORKDIR /app
# Migrazioni: `docker run --rm ... ecoqui-api alembic upgrade head`
COPY --chown=root:root alembic.ini ./
COPY --chown=root:root migrations ./migrations

USER ecoqui
VOLUME ["/data/photos"]
EXPOSE 8000

# Niente curl nell'immagine: il controllo usa la libreria standard.
HEALTHCHECK --interval=30s --timeout=4s --start-period=15s --retries=3 \
    CMD ["python", "-c", "import sys, urllib.request as u; sys.exit(0 if u.urlopen('http://127.0.0.1:8000/healthz', timeout=3).status == 200 else 1)"]

# --proxy-headers: l'IP reale per il rate limiting arriva dal reverse proxy. Impostare
# FORWARDED_ALLOW_IPS con l'IP/rete del proxy (default: solo 127.0.0.1).
CMD ["uvicorn", "ecoqui.config.app_factory:create_app", "--factory", \
     "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--no-server-header"]
