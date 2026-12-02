# Ecoqui API

Backend di Ecoqui: segnalazione dei rifiuti abbandonati, classificazione con AI e organizzazione
della pulizia. Python 3.13, FastAPI, SQLAlchemy 2 (async) su PostgreSQL/PostGIS.

## Avvio rapido (sviluppo)

```bash
cd backend
uv sync --extra ai            # oppure: pip install -e ".[ai]"
uv run uvicorn ecoqui.config.app_factory:create_app --factory --reload
# http://localhost:8000/docs  (OpenAPI attiva solo fuori da produzione)
```

Senza `ECOQUI_DATABASE_URL` l'API usa repository in memoria (i dati si perdono al riavvio), con
classificatore finto (`stub`) e una chiave JWT effimera: va bene per provare, non per altro.

Con un database vero:

```bash
export ECOQUI_DATABASE_URL=postgresql://user:password@localhost:5432/ecoqui   # serve PostGIS
uv run alembic upgrade head
```

Test: `uv run pytest tests/unit` (veloci, senza dipendenze esterne);
`uv run pytest` per tutti. I test del repository SQL partono solo se `ECOQUI_TEST_DATABASE_URL`
punta a un database di prova con PostGIS (la tabella `reports` viene creata e poi eliminata).
Qualità: `ruff check`, `mypy`, `lint-imports`, `bandit -r src`.

## Variabili d'ambiente (prefisso `ECOQUI_`)

| Variabile | Default | Note |
|---|---|---|
| `APP_ENV` | `dev` | `dev` / `test` / `prod`. In `prod` DB e chiave JWT sono obbligatori |
| `DATABASE_URL` | – | `postgresql://...` (convertito per asyncpg). Vuota = memoria, solo dev |
| `JWT_PUBLIC_KEY` / `JWT_PUBLIC_KEY_FILE` | – | Chiave pubblica PEM (Ed25519 o P-256) dell'identity provider |
| `JWT_ISSUER`, `JWT_AUDIENCE` | `ecoqui`, `ecoqui-api` | Verificati su ogni token, insieme a `exp`. In prod vanno impostati esplicitamente. Gli operatori (`role=municipality`) devono avere il claim `municipality_code` (ISTAT, 6 cifre) |
| `CORS_ORIGINS` | `localhost:3000` in dev | Elenco esplicito, separato da virgole. Mai `*` |
| `RATE_LIMIT_PER_MINUTE` | `30` | Scritture (POST), per utente autenticato |
| `RATE_LIMIT_READ_PER_MINUTE` | `120` | Letture, per utente o per IP (IPv6: /64) |
| `RATE_LIMIT_NEARBY_PER_MINUTE` | `30` | Ricerca per zona (`/v1/reports/nearby`) |
| `MUNICIPALITIES` | Bariano | Array JSON di Comuni serviti: `code` ISTAT, `name`, bbox `min_lat/min_lon/max_lat/max_lon` |
| `STORAGE_DIR` | `var/photos` | Dove salvare le foto ripulite |
| `MAX_UPLOAD_BYTES` | `8388608` | Massimo per singola foto |
| `AI_PROVIDER` | `stub` | `stub` o `pydantic_ai` (obbligatorio in prod) |
| `AI_MODEL` | `google-gla:gemini-flash-lite-latest` | Modello vision; la chiave del provider va nella sua variabile (es. `GOOGLE_API_KEY`) |
| `AI_TIMEOUT_S` | `20` | Timeout della classificazione |

Dietro un reverse proxy avviare uvicorn con `--proxy-headers` e `FORWARDED_ALLOW_IPS` ristretto
al proxy (l'immagine Docker lo fa già per il flag): serve per il rate limiting per IP.

## Architettura (esagonale)

- `domain/`: regole pure (segnalazione, posizione, guida allo smaltimento, priorità). Nessuna dipendenza.
- `application/`: casi d'uso (`ReportService`) e porte (`Protocol`); i fake in memoria servono ai test.
- `adapters/inbound/http/`: FastAPI. Schemi, auth JWT, errori uniformi, header di sicurezza, rate limit.
- `adapters/outbound/`: persistenza SQLAlchemy/PostGIS, foto su disco, classificatore PydanticAI, ambiente.
- `config/`: impostazioni e `Container`, l'unico posto che sceglie e collega gli adapter.
- Le dipendenze vanno solo verso il basso (config → adapters → application → domain): lo verifica `import-linter`.
- Privacy: la ricerca pubblica filtra sulla posizione arrotondata (`location_public`) e ordina per data, mai per distanza; le segnalazioni respinte le vede solo il Comune competente; la posizione pubblica è arrotondata a ~100 m; le foto perdono EXIF/GPS prima di essere salvate o inviate all'AI.
- Docker: `docker build -t ecoqui-api .` — utente non root, healthcheck su `/healthz`.
