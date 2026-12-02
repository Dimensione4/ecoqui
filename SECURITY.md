# Sicurezza

## Segnalare una vulnerabilità

Non aprire una issue pubblica. Usa **GitHub → Security → Report a vulnerability** su questo repository (segnalazione privata). Rispondiamo entro 5 giorni lavorativi.

## Principi applicati

- **Privacy prima di tutto.** Dalle foto vengono rimossi tutti i metadati (EXIF/GPS) prima del salvataggio; le immagini vengono ricodificate. Agli altri cittadini viene mostrata una posizione arrotondata (circa 100 m): la posizione esatta la vedono solo il Comune e chi ha preso in carico la pulizia. L'identità di chi segnala non viene mai mostrata.
- **Regole nel dominio.** I permessi (chi conferma, chi prende in carico, chi chiude) sono regole dell'aggregato `Report`, testate, e non controlli sparsi nei controller.
- **Rifiuti pericolosi.** Amianto, sostanze chimiche e batterie non vengono mai assegnati a volontari: l'app dice di non toccarli e coinvolge le autorità.
- **Input mai fidati.** Il tipo dei file viene verificato dai magic bytes, con limiti di dimensione e di pixel contro le decompression bomb. Query solo parametrizzate. Schemi Pydantic in ingresso e in uscita.
- **Autenticazione.** JWT firmati con algoritmi asimmetrici fissati (EdDSA/ES256), con verifica di scadenza, issuer e audience.
- **Difesa in profondità.** Header di sicurezza (CSP, HSTS, Permissions-Policy), CORS esplicito, rate limiting, utente non root nei container.
- **Supply chain.** Dependabot, pip-audit, pnpm audit, CodeQL e bandit girano in CI a ogni push.
