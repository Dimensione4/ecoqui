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
| `OIDC_ISSUER` | – | Provider di identità (Zitadel), es. `https://auth.dimensione4.it`; identico al claim `iss`. **In prod è obbligatoria** (in alternativa alla chiave statica) |
| `OIDC_AUDIENCE` | – | ID del progetto Zitadel (claim `aud`). Obbligatoria con `OIDC_ISSUER` |
| `OIDC_JWKS_URL` | dalla discovery | Facoltativa: se manca si legge `jwks_uri` da `{issuer}/.well-known/openid-configuration` |
| `JWT_PUBLIC_KEY` / `JWT_PUBLIC_KEY_FILE` | – | Solo sviluppo/test: chiave pubblica PEM statica, alternativa a OIDC (non insieme) |
| `JWT_ISSUER`, `JWT_AUDIENCE` | `ecoqui`, `ecoqui-api` | Solo con la chiave statica: claim `iss`/`aud` attesi, e claim `role` + `municipality_code` (6 cifre, obbligatorio per `municipality`) |
| `CORS_ORIGINS` | `localhost:3000` in dev | Elenco esplicito, separato da virgole. Mai `*` |
| `RATE_LIMIT_PER_MINUTE` | `30` | Scritture (POST), per utente autenticato |
| `RATE_LIMIT_READ_PER_MINUTE` | `120` | Letture, per utente o per IP (IPv6: /64) |
| `RATE_LIMIT_NEARBY_PER_MINUTE` | `30` | Ricerca per zona (`/v1/reports/nearby`) |
| `MUNICIPALITIES` | Bariano | Array JSON di Comuni serviti: `code` ISTAT, `name`, bbox `min_lat/min_lon/max_lat/max_lon` |
| `OVERPASS_ENABLED` | `true` | Centri di raccolta e Comune da OpenStreetMap (Overpass). `false` = solo registro curato, nessuna chiamata di rete (usato nei test) |
| `OVERPASS_URL` | `https://overpass-api.de/api/interpreter` | Istanza Overpass da usare |
| `OVERPASS_TIMEOUT_S` | `10` | Timeout delle richieste a Overpass |
| `STORAGE_DIR` | `var/photos` | Dove salvare le foto ripulite |
| `MAX_UPLOAD_BYTES` | `8388608` | Massimo per singola foto |
| `AI_PROVIDER` | `stub` | `stub` o `pydantic_ai` (obbligatorio in prod) |
| `AI_MODEL` | `google-gla:gemini-flash-lite-latest` | Modello vision; la chiave del provider va nella sua variabile (es. `GOOGLE_API_KEY`) |
| `AI_TIMEOUT_S` | `20` | Timeout della classificazione |

Dietro un reverse proxy avviare uvicorn con `--proxy-headers` e `FORWARDED_ALLOW_IPS` ristretto
al proxy (l'immagine Docker lo fa già per il flag): serve per il rate limiting per IP.

## Identità: Zitadel (OIDC)

L'API non emette token: verifica quelli di Zitadel. Le chiavi pubbliche si scaricano dal JWKS
(cache di 1 ora, ricaricate se arriva un `kid` sconosciuto, al massimo una volta ogni 30 s;
timeout 5 s, mai bloccanti). Accettati: `RS256`, `ES256`, `EdDSA`; mai `HS*` né `none`.
Obbligatori `exp`, `iss`, `aud`, `sub` (tolleranza di clock 30 s). Se il provider non risponde
e non ci sono chiavi in cache, l'API risponde 503 (`auth.unavailable`), non 401.

Lato Zitadel: nel progetto abilita **Assert Roles on Authentication**; nell'applicazione imposta
**Auth Token Type = JWT** (con token opaque questa verifica non funziona) e richiedi gli scope
`openid` e `urn:zitadel:iam:org:project:id:<projectId>:aud` (così l'`aud` contiene il progetto).
Il frontend deve inviare all'API l'**access token**. `OIDC_AUDIENCE` è l'ID del progetto.

Ruoli di progetto (claim `urn:zitadel:iam:org:project:roles`, oppure
`urn:zitadel:iam:org:project:<projectId>:roles` per il progetto configurato):

| Ruolo Zitadel | Ruolo in Ecoqui |
|---|---|
| `admin` | amministratore, governa ogni Comune |
| `municipality.<ISTAT 6 cifre>`, es. `municipality.016018` | operatore di quel Comune |
| nessuno dei due | cittadino |

Con più ruoli prevale `admin`. Due ruoli `municipality.*` con codici diversi sono ambigui e
`municipality.<altro>` malformato è un errore: in entrambi i casi 401 con un messaggio chiaro
(`auth.ambiguous_roles`, `auth.invalid_roles`). Gli altri ruoli del progetto sono ignorati. I
claim `role` e `municipality_code` valgono solo con la chiave statica.

## Centri di raccolta

`GET /v1/collection-centres?lat=&lon=&radius_m=` (pubblico, rate limit di lettura, `Cache-Control:
public, max-age=600`): fino a 10 centri dal più vicino, con distanza, orari reali, `open_now`
(calcolato in Europe/Rome) e fonte. Raggio di default 15000 m, limitato tra 1000 e 50000.
Le fonti sono due, unite senza doppioni (entro ~150 m vince il registro):

- **Registro curato**: `src/ecoqui/adapters/outbound/disposal/registry.json`, versionato nel
  pacchetto. Contiene solo voci verificate sulla fonte ufficiale (con `verified_on`).
- **OpenStreetMap** via Overpass (`amenity=recycling` + `recycling_type=centre`), con cache di
  12 ore. Se Overpass non risponde si ottiene comunque il registro, mai un errore. Il Comune del
  punto si ricava con `is_in` (livello 8, `ref:ISTAT`).

## Architettura (esagonale)

- `domain/`: regole pure (segnalazione, posizione, guida allo smaltimento, centri di raccolta e orari, priorità). Nessuna dipendenza.
- `application/`: casi d'uso (`ReportService`) e porte (`Protocol`); i fake in memoria servono ai test.
- `adapters/inbound/http/`: FastAPI. Schemi, auth JWT, errori uniformi, header di sicurezza, rate limit.
- `adapters/outbound/`: persistenza SQLAlchemy/PostGIS, foto su disco, classificatore PydanticAI, ambiente.
- `config/`: impostazioni e `Container`, l'unico posto che sceglie e collega gli adapter.
- Le dipendenze vanno solo verso il basso (config → adapters → application → domain): lo verifica `import-linter`.
- Privacy: la ricerca pubblica filtra sulla posizione arrotondata (`location_public`) e ordina per data, mai per distanza; le segnalazioni respinte le vede solo il Comune competente; il pin pubblico è arrotondato a 5 decimali (~1 m, quindi preciso per tutti: decisione di prodotto) e la precisione del GPS (`accuracy_m`, opzionale, 0-5000 m) è esposta con la segnalazione; le foto perdono EXIF/GPS prima di essere salvate o inviate all'AI.
- Docker: `docker build -t ecoqui-api .` — utente non root, healthcheck su `/healthz`.
