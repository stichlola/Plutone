# Piattaforma Plutone

Piattaforma separata dal sito. Ha un suo server, i suoi dati e un suo indirizzo.

- **Pubblico** (senza registrazione): `/` elenco degli spazi approvati, in due sezioni (locali interi e vetrine). `/spazio.html?id=…` dettaglio.
- **Proprietari**: `/accedi.html` registrazione e accesso, `/area.html` per pubblicare, modificare ed eliminare i propri annunci.
- **Backend Plutone**: `/gestione/` con utente e password nostri. Approva, rifiuta, nasconde, elimina annunci e gestisce gli utenti.
- Ogni annuncio nuovo o modificato resta "in attesa" finché non lo approviamo.
- Le pagine hanno `noindex`: non compaiono su Google. Si raggiungono solo dal link diretto.

## Provarla sul computer

1. Installa Node.js 18 o più recente.
2. In questa cartella: `npm install`.
3. Copia `.env.example` in `.env` e scrivi `ADMIN_USER` e `ADMIN_PASSWORD` (almeno 10 caratteri).
4. `npm start`, poi apri http://localhost:4000 (backend: http://localhost:4000/gestione/).

## Dati

Tutto è in file JSON nella cartella `data/` (o in `DATA_DIR`): `utenti.json`, `annunci.json`, `uploads/` per le foto.
Per non perdere i dati, quella cartella deve stare su un disco che resta tra un riavvio e l'altro. Fai copie di sicurezza.

## Metterla online

Serve un computer sempre acceso con Node.js e una cartella persistente. Opzioni:

- un servizio come Render, Railway o Fly.io, con disco persistente;
- un piccolo server (VPS) tuo, con Node.js e HTTPS;
- un computer di casa o di studio, reso raggiungibile con Cloudflare Tunnel.

Vercel non va bene per questa piattaforma, perché non conserva i file.
Sempre con HTTPS: gli accessi usano cookie sicuri.
