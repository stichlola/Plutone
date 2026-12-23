# Piattaforma Plutone

Piattaforma separata dal sito. È un piccolo server Node con i dati in file JSON.

- **Vista pubblica** (`/`): elenco degli spazi approvati, in due sezioni: locali interi e vetrine. Si vede senza registrarsi.
- **Area proprietari** (`/area.html`): registrazione, accesso, pubblicazione e modifica degli annunci con foto.
- **Backend di Plutone** (`/gestione/`): accesso con le nostre credenziali. Si approvano, rifiutano, nascondono o eliminano gli annunci e si gestiscono gli utenti.

Ogni annuncio nuovo o modificato resta "in attesa" finché Plutone non lo approva. La piattaforma non è collegata al sito e non compare nei motori di ricerca (`noindex`).

## Provarla sul computer

1. Installa Node 18 o più recente.
2. In questa cartella: `npm install`
3. Copia `.env.example` in `.env` e scrivi `ADMIN_USER` e `ADMIN_PASSWORD` (almeno 10 caratteri).
4. `npm start`
5. Apri `http://localhost:4000` (backend: `http://localhost:4000/gestione/`).

## Metterla online

Vercel non può eseguirla: serve un hosting che faccia girare un server Node, per esempio Render o Railway.

- Cartella da pubblicare (root directory): `piattaforma`
- Comando di installazione: `npm install`
- Comando di avvio: `npm start`
- Variabili d'ambiente: `ADMIN_USER`, `ADMIN_PASSWORD` e, se vuoi, `CONTACT_EMAIL`.
- **Disco persistente:** utenti, annunci e foto stanno in file. Senza un disco persistente si perdono a ogni riavvio. Crea un disco, per esempio montato in `/var/data`, e imposta `DATA_DIR=/var/data`.

Quando è online, il link da condividire è l'indirizzo che assegna l'hosting (o un dominio dedicato). Il backend è lo stesso indirizzo con `/gestione/` in fondo. Non c'è nessun link dal sito a questa piattaforma.

## Dati

Nella cartella dei dati (`data/` oppure `DATA_DIR`): `utenti.json`, `annunci.json`, `uploads/` (foto) e `segreto.key` (chiave degli accessi). Fai una copia di questa cartella ogni tanto. Non va mai su GitHub.
