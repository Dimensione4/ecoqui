# Contribuire a Ecoqui

Grazie! Qualche regola per mantenere il progetto pulito.

## Principi

- **Prima il test.** Ogni regola nuova nasce da un test che fallisce (TDD). Il dominio si testa in millisecondi.
- **Le regole stanno nel dominio.** Niente logica di business nei controller, nei componenti React o nel database.
- **Confini esagonali.** `domain` non importa nulla di esterno; `application` dipende solo da `domain`. La CI lo verifica con `lint-imports`.
- **Accessibile a tutte le età.** Target di tocco ≥48px, etichette testuali, contrasto AA, una sola azione principale per schermata.
- **Privacy by design.** Nessun dato personale nei log, posizione pubblica arrotondata, foto senza metadati.

## Convenzioni

- Codice e identificatori in inglese; testi dell'interfaccia, docstring e documentazione in italiano.
- Commit nello stile [Conventional Commits](https://www.conventionalcommits.org/it/) (`feat:`, `fix:`, `docs:`…).
- Testi dell'interfaccia solo in `frontend/messages/*.json`, mai scritti a mano nei componenti.

## Prima di aprire una PR

```bash
cd backend && uv run ruff check . && uv run mypy && uv run lint-imports && uv run pytest
cd frontend && pnpm lint && pnpm typecheck && pnpm test
```

## Licenza dei contributi

Inviando una pull request accetti che il tuo contributo sia distribuito con la stessa licenza del progetto ([PolyForm Noncommercial 1.0.0](LICENSE.md)) e che l'autore del progetto possa concederlo anche con licenze commerciali dedicate.
