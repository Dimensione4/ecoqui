# ADR 0001 — Architettura esagonale e DDD

- **Stato:** accettata
- **Data:** 2026-12-02

## Contesto

Ecoqui nasce come progetto open source da proporre ai Comuni, con l'obiettivo di diventare una startup green. Deve poter cambiare provider (AI, mappe, storage, database) senza riscrivere le regole e deve essere leggibile da chi contribuisce.

## Decisione

Backend Python organizzato a porte e adattatori:

```
domain/        regole pure: Report (aggregato), GeoPoint, Classification,
               guida allo smaltimento, priorità. Zero dipendenze esterne.
application/   casi d'uso (ReportService) e porte (Protocol): ReportRepository,
               PhotoStorage, WasteClassifier, EnvironmentContext, EventPublisher.
adapters/      FastAPI (ingresso); PostGIS, storage foto, AI vision, OSM (uscita).
config/        composizione: settings e container di dipendenze.
```

I confini **sono verificati in CI** con `import-linter`: il dominio non può importare FastAPI, SQLAlchemy o Pydantic, e l'applicazione non può importare gli adapter.

## Conseguenze

- Il dominio si testa in millisecondi, senza database (TDD).
- L'AI suggerisce *cosa* è il rifiuto; *dove* va portato lo decidono regole deterministiche e leggibili (`domain/disposal/guide.py`). Un errore del modello non diventa mai un consiglio pericoloso.
- Cambiare provider AI significa scrivere un nuovo adapter di `WasteClassifier`.
