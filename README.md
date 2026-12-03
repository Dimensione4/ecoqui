<p align="center">
  <img src="docs/assets/banner.svg" alt="Ecoqui — Ecco qui: lo vedi, lo segnali, si ripulisce." width="100%">
</p>

<p align="center">
  <a href="#licenza"><img alt="Licenza: PolyForm Noncommercial 1.0.0" src="https://img.shields.io/badge/licenza-PolyForm%20Noncommercial-005823?style=for-the-badge"></a>
  <img alt="PWA mobile first" src="https://img.shields.io/badge/PWA-mobile%20first-137333?style=for-the-badge">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-181c20?style=for-the-badge&logo=nextdotjs&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python%203.13-006e2c?style=for-the-badge&logo=fastapi&logoColor=white">
  <img alt="Mappe OpenStreetMap" src="https://img.shields.io/badge/mappe-OpenStreetMap-0060ca?style=for-the-badge&logo=openstreetmap&logoColor=white">
  <img alt="Nato a Bariano (BG)" src="https://img.shields.io/badge/nato%20a-Bariano%20(BG)-34a853?style=for-the-badge">
</p>

<p align="center">
  <b>Ecoqui</b> è la web app installabile che trasforma un sacco abbandonato in un problema risolto.<br>
  Fotografi, l'AI riconosce il rifiuto, l'app ti dice dove va, e Comune e volontari lo fanno sparire.
</p>

---

## 🌱 Perché nasce Ecoqui

Basta una passeggiata in campagna per trovarli: sacchi lasciati ai bordi dei campi, secchi di vernice dietro una siepe, pneumatici nel fosso, un materasso lungo la roggia. Spesso chi li trova vorrebbe fare qualcosa, ma non sa **a chi dirlo**, **se può toccarli** e **dove vanno portati**. Così il rifiuto resta lì, e intanto ne arrivano altri.

Ecoqui nasce per accorciare la distanza tra *"guarda qui"* e *"fatto, è pulito"*:

- **per il cittadino**, che con una foto segnala in 30 secondi e scopre subito se quel rifiuto va nel porta a porta, al centro di raccolta o se è meglio non toccarlo affatto;
- **per i volontari**, che vedono sulla mappa cosa c'è da ripulire vicino a casa e possono organizzarsi, anche in occasione di giornate ecologiche e feste di paese;
- **per il Comune**, che riceve segnalazioni già verificate, classificate e messe in ordine di priorità, al posto di telefonate e foto sparse su WhatsApp.

Il primo obiettivo è il **Comune di Bariano (BG)**: un pilota reale, misurabile, da presentare poi ai Comuni vicini e alla Regione. Il progetto è sviluppato **alla luce del sole**, con il codice aperto qui, perché chiunque possa verificarlo, studiarlo e contribuire.

## ✨ Cosa fa l'app

| | |
|---|---|
| 🗺️ **Mappa viva** | Tutte le segnalazioni intorno a te, su una mappa libera e aggiornata (OpenStreetMap) con stile Ecoqui e vista satellitare da ortofoto aperte. |
| 📸 **Segnala in 3 passi** | Foto → dettagli → invio. Il GPS si rileva da solo e la descrizione è facoltativa. |
| 🤖 **Riconoscimento AI** | Plastica, vetro, carta, RAEE, ingombranti, inerti, pneumatici, pericolosi… con stima della quantità e di come è confezionato (sparso, in sacchi, in secchi). |
| ♻️ **Dove lo butto?** | Ti dice se va nel porta a porta, al centro di raccolta o al ritiro su prenotazione, oppure se serve l'intervento del Comune. Per amianto e sostanze chimiche la risposta è sempre una: **non toccare**. |
| ✅ **Verifica della comunità** | Tre conferme di altri cittadini, oppure quella del Comune, rendono una segnalazione "verificata". Niente spam, niente doppioni. |
| 🧤 **Ci penso io** | Un volontario prende in carico la pulizia e la chiude con la foto del "dopo". Il prima e il dopo restano visibili a tutti. |
| 🏛️ **Pannello per il Comune** | Priorità d'intervento da 0 a 100 con criteri trasparenti: pericolosità, quantità, vicinanza a rogge e scuole, conferme, anzianità. |
| 🏅 **EcoPunti** | Chi segnala e chi ripulisce accumula punti: la cura del territorio diventa un gioco di squadra. |

> Alcune funzioni sono ancora in sviluppo: lo stato aggiornato è nella [roadmap](#️-roadmap).

Ecoqui è pensata **per tutte le età**: pulsanti grandi, testi chiari, una sola azione principale per schermata e piena compatibilità con il testo ingrandito del telefono. Si installa dal browser come un'app, senza passare dagli store.

## 🔐 Privacy e sicurezza, prima di tutto

- **Le tue foto non raccontano dove abiti.** Dalle immagini vengono tolti tutti i metadati (EXIF/GPS) prima del salvataggio.
- **Il pin della segnalazione è preciso** (2-3 m, come il GPS) per tutti: serve a trovare davvero il rifiuto. Chi segnala resta comunque anonimo agli altri.
- **Chi segnala resta riservato**: agli altri cittadini non viene mai mostrato.
- **L'AI propone, le regole decidono.** Cosa fare con un rifiuto lo stabiliscono regole scritte, testate e leggibili, non il modello. Un errore dell'AI non può mai diventare un consiglio pericoloso.
- Autenticazione con firme asimmetriche, header di sicurezza, rate limiting, controlli automatici sulle dipendenze e analisi statica a ogni modifica. Dettagli in [SECURITY.md](SECURITY.md).

## 🧭 Come è costruita

```mermaid
flowchart LR
  subgraph App["📱 PWA · Next.js 16"]
    UI[Schermate mobile first] --> Map[MapLibre + OSM]
  end
  subgraph API["🐍 API · FastAPI"]
    HTTP[Adapter HTTP] --> UC[Casi d'uso]
    UC --> D[(Dominio<br/>regole pure)]
    UC --> P{{Porte}}
    P --> DB[(PostgreSQL + PostGIS)]
    P --> AI[Classificatore AI]
    P --> PH[Storage foto ripulite]
  end
  App -- HTTPS / JSON --> HTTP
```

| Parte | Tecnologie |
|---|---|
| `frontend/` | Next.js 16 (App Router, SSR per la SEO), React 19, TypeScript strict, Tailwind CSS v4 con design token, next-intl (italiano di default), MapLibre GL + PMTiles, Serwist per l'offline |
| `backend/` | Python 3.13, FastAPI, **architettura esagonale + DDD**, SQLAlchemy 2 + PostGIS, PydanticAI per la visione (provider intercambiabile) |
| Qualità | **TDD**, mypy strict, ruff, confini architetturali verificati in CI con import-linter, CodeQL, bandit, pip-audit, Dependabot |

Le decisioni importanti sono documentate in [`docs/adr/`](docs/adr). Le regole di business vivono in [`backend/src/ecoqui/domain/`](backend/src/ecoqui/domain) e si testano in millisecondi, senza database.

### Avvio rapido

```bash
# API
cd backend
uv sync --all-extras --group dev
uv run pytest
uv run uvicorn ecoqui.config.app_factory:create_app --factory --reload

# App
cd frontend
pnpm install
pnpm dev
```

## 🛣️ Roadmap

- [x] Dominio delle segnalazioni, guida allo smaltimento, priorità d'intervento
- [x] API sicura, PostGIS, foto senza metadati, classificatore AI
- [ ] App mobile: mappa, segnalazione in 3 passi, dettaglio, profilo ed EcoPunti
- [ ] Pannello per il Comune: priorità, statistiche, costi evitati, esportazioni
- [ ] Giornate ecologiche e feste di paese con raccolta organizzata
- [ ] Layout tablet e desktop
- [ ] Mappa "nostra": tile vettoriali proprie con dettagli dedicati al territorio
- [ ] Modello di visione addestrato su un dataset aperto e anonimizzato
- [ ] Pilota con il Comune di Bariano 🌾

## 🤝 Contribuire

Idee, segnalazioni di bug e pull request sono benvenute. Leggi prima [CONTRIBUTING.md](CONTRIBUTING.md). Per le vulnerabilità usa la [segnalazione privata](SECURITY.md), non le issue pubbliche.

## Licenza

Ecoqui è distribuito con licenza **[PolyForm Noncommercial 1.0.0](LICENSE.md)**: il codice è aperto e consultabile, ma **non è libero per usi commerciali**.

| ✅ Puoi | ❌ Non puoi |
|---|---|
| studiarlo, provarlo, usarlo per progetti personali, didattici o di ricerca | venderlo, rivenderlo o offrirlo a pagamento, nemmeno modificato |
| modificarlo e condividerlo per scopi non commerciali | usarlo dentro prodotti o servizi commerciali |
| usarlo in associazioni ed enti non profit | togliere le note di copyright e il riferimento al progetto originale |

Chi usa o ridistribuisce Ecoqui deve **mantenere le righe `Required Notice`** del file di licenza, che danno credito all'autore e al progetto originale. Per un uso commerciale o una licenza dedicata, contatta **[Dimensione 4](https://dimensione4.it)**.

### Crediti

Le illustrazioni 3D in `frontend/public/icons3d/` sono del set [3dicons](https://3dicons.co) di Vijay Verma, licenza CC0 (testo in `frontend/public/icons3d/LICENSE-3DICONS.txt`). Gli avatar del profilo (`frontend/public/icons3d/avatars/`) sono derivati da [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) di Microsoft, licenza MIT (testo in `frontend/public/icons3d/LICENSE-FLUENT-EMOJI.txt`).

---

<p align="center">
  Ideato e sviluppato da <b>Dario Marco Bellini</b> · <a href="https://dimensione4.it">Dimensione 4</a><br>
  <sub>Fatto con cura a Bariano, per ogni campo, fosso e sentiero che merita di tornare pulito. 🌿</sub>
</p>
