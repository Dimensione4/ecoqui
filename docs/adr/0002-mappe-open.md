# ADR 0002 — Mappe open source, personalizzabili e nostre

- **Stato:** accettata
- **Data:** 2026-12-02

## Decisione

- **Motore:** MapLibre GL JS (open source, vettoriale, WebGL). Nessuna dipendenza da Google Maps o Mapbox.
- **Dati base:** OpenStreetMap, aggiornato ogni giorno dalla community, in formato **PMTiles** (Protomaps). È un singolo file statico, ospitabile sulla nostra VPS o su un CDN, senza server di tile.
- **Stile:** stile MapLibre scritto da noi a partire dai design token dell'app: stessi colori, stessa tipografia, livelli dedicati (rogge e fossi in evidenza, isole ecologiche, scuole, sentieri di campagna).
- **Satellite / ortofoto:** livello raster da fonti aperte, per esempio le ortofoto AGEA tramite Geoportale Regione Lombardia (WMS) oppure Sentinel-2 cloudless (EOX, CC BY 4.0), con attribuzione visibile.
- **Fase successiva ("mappa nostra"):** tile vettoriali generate con Planetiler da un estratto OSM della Lombardia, arricchite con i nostri dati (punti critici storici, percorsi di pulizia, centri di raccolta per Comune) e con ortofoto ad alta risoluzione dove le licenze lo consentono.

## Perché

Controllo totale dello stile e del livello di dettaglio, costo zero per le richieste, dati aggiornati dalla community e nessun vincolo verso fornitori proprietari.
