<p align="center">
  <img src="frontend/public/brand/logo.svg" alt="Ecoqui" width="96" height="96">
</p>

<h1 align="center">Ecoqui</h1>
<p align="center"><strong>Ecco qui: lo vedi, lo segnali, si ripulisce.</strong></p>

Ecoqui è una **web app installabile (PWA)**, open source, per segnalare i rifiuti abbandonati nei campi, nei fossi e lungo i sentieri. Basta una foto: l'AI riconosce il tipo di rifiuto, l'app spiega dove va portato e Comune e volontari si organizzano per ripulire. Il primo pilota è previsto a **Bariano (BG)**.

> Progetto di [Dimensione 4](https://dimensione4.it) di Dario Marco Bellini, sviluppato alla luce del sole.

## Come funziona

1. **Fotografa.** La posizione GPS si rileva da sola. Dalle foto vengono tolti i metadati e agli altri cittadini viene mostrata una posizione arrotondata.
2. **L'AI classifica.** Plastica, vetro, RAEE, ingombranti, inerti, pneumatici, pericolosi… con quantità e confezionamento (sparso, in sacchi, in secchi).
3. **Ecoqui consiglia dove va.** Porta a porta, centro di raccolta, ritiro su prenotazione o intervento del Comune. Le regole sono deterministiche e leggibili: l'AI suggerisce *cosa* è il rifiuto, mai *cosa fare* con i rifiuti pericolosi.
4. **La comunità verifica.** Tre conferme indipendenti, oppure il Comune, rendono la segnalazione "verificata".
5. **Qualcuno ripulisce.** Un volontario o il Comune la prende in carico e la chiude con la foto del "dopo". Amianto e sostanze chimiche: solo il Comune.

## Architettura

| Parte | Tecnologie |
|---|---|
| `frontend/` | Next.js 16 (App Router, SSR/SSG per la SEO), React 19, TypeScript strict, Tailwind v4, next-intl (italiano di default), MapLibre + OpenStreetMap (PMTiles), Serwist (PWA offline) |
| `backend/` | Python 3.13, FastAPI, architettura esagonale + DDD, PostgreSQL/PostGIS, PydanticAI per la visione (provider intercambiabile) |
| Qualità | TDD, mypy strict, ruff, confini architetturali verificati con import-linter, CodeQL, bandit, pip-audit, Dependabot |

Le decisioni sono documentate in [`docs/adr/`](docs/adr). Le regole di business sono in `backend/src/ecoqui/domain/` e sono testabili senza database.

## Avvio rapido

```bash
# backend
cd backend && uv sync --all-extras --group dev && uv run pytest
uv run uvicorn ecoqui.adapters.inbound.http.app:app --reload

# frontend
cd frontend && pnpm install && pnpm dev
```

## Roadmap

- [x] Dominio delle segnalazioni, guida allo smaltimento, priorità d'intervento
- [ ] API, PostGIS, upload sicuro delle foto, classificatore AI
- [ ] App mobile: mappa, segnalazione in 3 passi, dettaglio, profilo e EcoPunti
- [ ] Pannello per il Comune: priorità, costi evitati, esportazioni
- [ ] Giornate ecologiche e feste di paese con raccolta organizzata
- [ ] Layout tablet e desktop
- [ ] Mappa "nostra" con tile vettoriali proprie e ortofoto
- [ ] Modello di visione addestrato sui dati raccolti (dataset aperto e anonimizzato)

## Contribuire

Leggi [CONTRIBUTING.md](CONTRIBUTING.md). Per le vulnerabilità segui [SECURITY.md](SECURITY.md).

## Licenza

[AGPL-3.0-or-later](LICENSE): chiunque può usare, studiare e migliorare Ecoqui, ma chi lo offre come servizio deve condividere le proprie modifiche.
