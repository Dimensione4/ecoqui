# Messa online su Coolify

Ecoqui gira come **un unico Docker Compose** (`docker-compose.yml`): `web` (Next.js), `api` (FastAPI), `db` (PostgreSQL + PostGIS); l'`api` aggiorna lo schema del database a ogni avvio. Il login è affidato a **Zitadel**, un servizio separato e riutilizzabile da più progetti.

## 1. DNS

Record `A` verso l'IP del server Coolify di destinazione:

| Nome | Serve a |
|---|---|
| `ecoqui.dimensione4.it` | app (`web`, porta 3000) |
| `api.ecoqui.dimensione4.it` | API (`api`, porta 8000) |
| `auth.dimensione4.it` | Zitadel (login), condiviso tra i progetti |

## 2. Zitadel (una volta sola)

1. In Coolify: **+ New → Service → Zitadel**, dominio `https://auth.dimensione4.it`.
2. Nella console di Zitadel crea il **progetto** `Ecoqui`:
   - attiva *Assert Roles on Authentication*;
   - ruoli: `admin` e `municipality.016018` (Bariano). Ogni nuovo Comune è un nuovo ruolo `municipality.<codice ISTAT>`.
3. Nel progetto crea l'**applicazione** `Ecoqui Web`:
   - tipo **Web → User Agent** (SPA), Authorization Code + **PKCE**, nessun secret;
   - Redirect URI `https://ecoqui.dimensione4.it/auth/callback`, Post-logout URI `https://ecoqui.dimensione4.it/`;
   - **Auth Token Type: JWT** (il backend non accetta token opachi);
   - attiva *User Info inside ID Token* e il grant *Refresh Token*.
4. Annota il **Project ID** e il **Client ID**.

## 3. Ecoqui

1. In Coolify: **+ New → Public Repository** `https://github.com/Dimensione4/ecoqui`, branch `main`, build pack **Docker Compose**.
2. Domini: `web` → `https://ecoqui.dimensione4.it`, `api` → `https://api.ecoqui.dimensione4.it`.
3. Variabili d'ambiente:

| Variabile | Valore |
|---|---|
| `ECOQUI_OIDC_AUDIENCE` | Project ID di Zitadel |
| `NEXT_PUBLIC_OIDC_PROJECT_ID` | Project ID di Zitadel |
| `NEXT_PUBLIC_OIDC_CLIENT_ID` | Client ID dell'app `Ecoqui Web` |
| `GOOGLE_API_KEY` + `ECOQUI_AI_PROVIDER=pydantic_ai` | chiave Gemini da Google AI Studio (segreta). Senza: AI spenta, segnalazioni in revisione umana |
| `NEXT_PUBLIC_ARCGIS_API_KEY` | (facoltativa) chiave ArcGIS Location Platform per il satellite ad alta risoluzione (Esri World Imagery). Vedi sotto |

Le altre hanno già un default nel compose: domini, issuer, CORS, area della mappa (`ECOQUI_TILES_BBOX`). `SERVICE_PASSWORD_POSTGRES` la genera Coolify.

4. **Deploy.** La prima build scarica l'estratto OpenStreetMap dell'area (~9 MB) e richiede qualche minuto.

## Satellite ad alta risoluzione (facoltativo)

Senza chiave il satellite è Sentinel-2 (10 m per pixel): sfocato da vicino. Con una chiave ArcGIS la mappa usa Esri World Imagery (fino a zoom 19) e il selettore di posizione si apre sul satellite.

1. Crea un account gratuito su [location.arcgis.com](https://location.arcgis.com) → **API keys** → nuova chiave con il privilegio *Basemaps*.
2. Limita la chiave per referrer: `https://ecoqui.dimensione4.it/*` (la chiave è visibile nel browser, il referrer la rende inutilizzabile altrove).
3. Imposta `NEXT_PUBLIC_ARCGIS_API_KEY` e rifai il deploy (è una variabile di build). `NEXT_PUBLIC_ORTHO_TILES_URL`, se impostata, ha comunque la precedenza.

## Controlli dopo il deploy

- `https://api.ecoqui.dimensione4.it/healthz` → `{"status":"ok"}`
- `https://ecoqui.dimensione4.it/api/health` → ok
- La mappa di Bariano si vede; "Accedi con Ecoqui ID" porta a `auth.dimensione4.it`.
- Per diventare operatore del Comune, in Zitadel assegna all'utente il ruolo `municipality.016018`.

## Cambiare dominio

Aggiorna i domini in Coolify, le variabili `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL` ed `ECOQUI_CORS_ORIGINS`, e gli URI dell'app in Zitadel, poi rifai il deploy. Le `NEXT_PUBLIC_*` entrano nel bundle, quindi serve una nuova build.
