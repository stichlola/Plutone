// Piattaforma Plutone: i proprietari si registrano e pubblicano i loro spazi,
// Plutone li approva dal backend (/gestione) e tutti possono consultare quelli approvati.
// Separata dal sito: ha il suo server, i suoi dati e il suo indirizzo.
// Avvio:  npm install  &&  npm start   (credenziali del backend nel file .env)
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const multer = require("multer");

// ---------------------------------------------------------------- .env
(function loadEnv() {
  const file = path.join(__dirname, ".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
})();

const PORT = Number(process.env.PORT) || 4000;
const ADMIN_USER = (process.env.ADMIN_USER || "").trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const ADMIN_ON = ADMIN_USER.length >= 3 && ADMIN_PASSWORD.length >= 10;
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || "plutone.treviso@gmail.com";
const PUBLIC = path.join(__dirname, "public");
// DATA_DIR: utenti, annunci e foto. In hosting va su un disco persistente.
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, "data"));
const UPLOADS = path.join(DATA, "uploads");

const COOKIE_U = "pl_utente";
const COOKIE_A = "pl_gestione";
const UTENTE_GIORNI = 14;
const ADMIN_ORE = 8;
const MAX_FOTO = 5;
const MAX_FOTO_PER_UTENTE = 60;
const STATI = ["in_attesa", "approvato", "rifiutato", "nascosto"];
const FOTO_RE = /^[a-f0-9]{16}_[a-f0-9]{16}\.(jpg|png|webp)$/;

fs.mkdirSync(UPLOADS, { recursive: true });

// ---------------------------------------------------------------- dati (file JSON)
function leggi(nome, fallback = []) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, nome), "utf8")); }
  catch { return fallback; }
}
function scrivi(nome, valore) {
  const file = path.join(DATA, nome);
  fs.writeFileSync(file + ".tmp", JSON.stringify(valore, null, 2));
  fs.renameSync(file + ".tmp", file);
}
const nuovoId = () => crypto.randomBytes(8).toString("hex");

// chiave per firmare gli accessi: da ambiente oppure creata una volta sola nella cartella dei dati
const SECRET = (() => {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) return process.env.SESSION_SECRET;
  const file = path.join(DATA, "segreto.key");
  try { return fs.readFileSync(file, "utf8").trim(); }
  catch {
    const s = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(file, s, { mode: 0o600 });
    return s;
  }
})();

// ---------------------------------------------------------------- validazione
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isEmail = (v) => v.length <= 120 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);

// ---------------------------------------------------------------- password e accessi
function scrypt(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(password), salt, 64, (err, key) => (err ? reject(err) : resolve(key)));
  });
}
async function cifraPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt);
  return `s1$${salt.toString("hex")}$${key.toString("hex")}`;
}
async function passwordGiusta(password, salvata) {
  const [v, saltHex, keyHex] = String(salvata || "").split("$");
  if (v !== "s1" || !saltHex || !keyHex) return false;
  const key = await scrypt(password, Buffer.from(saltHex, "hex"));
  const atteso = Buffer.from(keyHex, "hex");
  return key.length === atteso.length && crypto.timingSafeEqual(key, atteso);
}
// password finta, per impiegare lo stesso tempo anche quando l'e-mail non esiste
const HASH_FINTO = "s1$" + "00".repeat(16) + "$" + crypto.scryptSync("finta", Buffer.alloc(16), 64).toString("hex");

function firma(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
  return body + "." + sig;
}
function verifica(token) {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const atteso = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(atteso);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return p && p.exp > Date.now() ? p : null;
  } catch { return null; }
}
function leggiCookie(req, nome) {
  const m = (req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + nome + "=([\\w.\\-]+)"));
  return m ? m[1] : null;
}
function impostaCookie(req, res, nome, valore, secondi) {
  const secure = req.secure ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${nome}=${valore}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${secondi}${secure}`);
}
const hashCorto = (s) => crypto.createHash("sha256").update(String(s)).digest();
const uguali = (a, b) => crypto.timingSafeEqual(hashCorto(a), hashCorto(b));

function accedi(req, res, utente) {
  const token = firma({ r: "u", u: utente.id, exp: Date.now() + UTENTE_GIORNI * 86400 * 1000 });
  impostaCookie(req, res, COOKIE_U, token, UTENTE_GIORNI * 86400);
}

function utenteCorrente(req) {
  const p = verifica(leggiCookie(req, COOKIE_U));
  if (!p || p.r !== "u") return null;
  const u = leggi("utenti.json").find((x) => x.id === p.u);
  return u && !u.bloccato ? u : null;
}
function richiediUtente(req, res, next) {
  const u = utenteCorrente(req);
  if (!u) return res.status(401).json({ error: "Accedi per continuare" });
  req.utente = u;
  next();
}
function adminCorrente(req) {
  if (!ADMIN_ON) return false;
  const p = verifica(leggiCookie(req, COOKIE_A));
  return Boolean(p && p.r === "a");
}
function richiediAdmin(req, res, next) {
  if (!ADMIN_ON) return res.status(503).json({ error: "Backend disattivato: imposta ADMIN_USER e ADMIN_PASSWORD" });
  if (!adminCorrente(req)) return res.status(401).json({ error: "Accesso richiesto" });
  next();
}

// limiti anti-abuso (per indirizzo IP)
function limitatore(max, finestraMs) {
  const colpi = new Map();
  return {
    pieno(ip) {
      const ora = Date.now();
      const l = (colpi.get(ip) || []).filter((t) => ora - t < finestraMs);
      if (l.length) colpi.set(ip, l); else colpi.delete(ip);
      return l.length >= max;
    },
    aggiungi(ip) {
      if (colpi.size > 5000) colpi.clear();
      const l = colpi.get(ip) || [];
      l.push(Date.now());
      colpi.set(ip, l);
    },
    azzera(ip) { colpi.delete(ip); },
  };
}
const limRegistrazioni = limitatore(10, 60 * 60 * 1000);
const limAccessi = limitatore(8, 15 * 60 * 1000);
const limAdmin = limitatore(5, 15 * 60 * 1000);
const limFoto = limitatore(40, 60 * 60 * 1000);

// ---------------------------------------------------------------- annunci
function pulisciAnnuncio(b, utente) {
  const tipo = b.tipo === "vetrina" || b.tipo === "locale" ? b.tipo : "";
  const titolo = str(b.titolo, 100);
  const indirizzo = str(b.indirizzo, 140);
  const mq = str(b.mq, 10).replace(",", ".");
  const descrizione = str(b.descrizione, 1500);
  const canone = str(b.canone, 80);
  const foto = Array.isArray(b.foto) ? [...new Set(b.foto.filter((f) => typeof f === "string"))] : [];

  if (!tipo) return { errore: "Scegli se è un locale intero o una vetrina" };
  if (titolo.length < 3) return { errore: "Scrivi un titolo (almeno 3 caratteri)" };
  if (indirizzo.length < 3) return { errore: "Indica la zona o l'indirizzo" };
  if (mq && !/^\d{1,5}(\.\d{1,2})?$/.test(mq)) return { errore: "I metri quadri devono essere un numero" };
  if (tipo === "locale" && !mq) return { errore: "Indica i metri quadri del locale" };
  if (descrizione.length < 20) return { errore: "Descrivi lo spazio in almeno 20 caratteri" };
  if (foto.length > MAX_FOTO) return { errore: `Puoi aggiungere al massimo ${MAX_FOTO} foto` };
  for (const f of foto) {
    if (!FOTO_RE.test(f) || !f.startsWith(utente.id + "_") || !fs.existsSync(path.join(UPLOADS, f))) {
      return { errore: "Una delle foto non è valida: caricala di nuovo" };
    }
  }
  return { dati: { tipo, titolo, indirizzo, mq, descrizione, canone, foto } };
}

// quello che vede chi consulta la piattaforma: nessun dato del proprietario
function pubblico(a) {
  return {
    id: a.id,
    rif: a.id.slice(0, 8).toUpperCase(),
    tipo: a.tipo,
    titolo: a.titolo,
    indirizzo: a.indirizzo,
    mq: a.mq,
    descrizione: a.descrizione,
    canone: a.canone,
    foto: a.foto.map((f) => "/uploads/" + f),
    data: a.approvatoIl || a.aggiornato,
  };
}
// quello che vede il proprietario dei propri annunci
function delProprietario(a) {
  return { ...pubblico(a), fotoNomi: a.foto, stato: a.stato, nota: a.nota || "", creato: a.creato, aggiornato: a.aggiornato };
}

function eliminaFile(nomi) {
  for (const f of nomi || []) {
    if (FOTO_RE.test(f)) fs.rm(path.join(UPLOADS, f), { force: true }, () => {});
  }
}
// foto caricate ma mai collegate a un annuncio (più vecchie di un giorno): le tolgo
function pulisciFotoOrfane() {
  try {
    const usate = new Set(leggi("annunci.json").flatMap((a) => a.foto));
    for (const f of fs.readdirSync(UPLOADS)) {
      const file = path.join(UPLOADS, f);
      if (FOTO_RE.test(f) && !usate.has(f) && Date.now() - fs.statSync(file).mtimeMs > 24 * 3600 * 1000) fs.rmSync(file, { force: true });
    }
  } catch { /* niente da fare */ }
}

// ---------------------------------------------------------------- app
const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(express.json({ limit: "50kb" }));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  // la piattaforma si apre solo da link diretto: niente motori di ricerca
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  if (req.path.startsWith("/api") || req.path.startsWith("/gestione")) res.setHeader("Cache-Control", "no-store");
  next();
});

// protezione CSRF: le modifiche arrivano solo dalle pagine della piattaforma (header personalizzato)
app.use("/api", (req, res, next) => {
  if (req.method !== "GET" && req.get("X-Plutone") !== "1") return res.status(403).json({ error: "Richiesta non valida" });
  next();
});

// ---------- pubblico: nessuna registrazione
app.get("/api/config", (req, res) => res.json({ email: CONTACT_EMAIL }));

app.get("/api/spazi", (req, res) => {
  const lista = leggi("annunci.json")
    .filter((a) => a.stato === "approvato")
    .sort((a, b) => String(b.approvatoIl || "").localeCompare(String(a.approvatoIl || "")));
  res.json(lista.map(pubblico));
});

app.get("/api/spazi/:id", (req, res) => {
  const a = leggi("annunci.json").find((x) => x.id === req.params.id && x.stato === "approvato");
  if (!a) return res.status(404).json({ error: "Spazio non trovato o non più disponibile" });
  res.json(pubblico(a));
});

// ---------- proprietari: registrazione e accesso
app.post("/api/registrazione", async (req, res) => {
  const ip = req.ip;
  if (limRegistrazioni.pieno(ip)) return res.status(429).json({ error: "Troppe registrazioni, riprova più tardi" });
  const b = req.body || {};
  if (str(b.sito_web, 100)) return res.json({ ok: true }); // campo trappola per i bot
  const nome = str(b.nome, 100);
  const email = str(b.email, 120).toLowerCase();
  const telefono = str(b.telefono, 30);
  const password = typeof b.password === "string" ? b.password : "";
  if (nome.length < 2) return res.status(400).json({ error: "Scrivi il tuo nome (o quello dell'azienda)" });
  if (!isEmail(email)) return res.status(400).json({ error: "E-mail non valida" });
  if (telefono && !/^[\d\s+().\-/]{6,30}$/.test(telefono)) return res.status(400).json({ error: "Numero di telefono non valido" });
  if (password.length < 8 || password.length > 100) return res.status(400).json({ error: "La password deve avere almeno 8 caratteri" });
  if (b.privacy !== true) return res.status(400).json({ error: "Per registrarti devi accettare l'informativa sulla privacy" });

  const pass = await cifraPassword(password);
  const utenti = leggi("utenti.json");
  if (utenti.some((u) => u.email === email)) return res.status(409).json({ error: "Esiste già un account con questa e-mail. Prova ad accedere." });
  limRegistrazioni.aggiungi(ip);
  const u = { id: nuovoId(), nome, email, telefono, pass, creato: new Date().toISOString(), bloccato: false };
  utenti.push(u);
  scrivi("utenti.json", utenti);
  accedi(req, res, u);
  res.json({ ok: true, utente: { nome: u.nome, email: u.email } });
});

app.post("/api/accesso", async (req, res) => {
  const ip = req.ip;
  if (limAccessi.pieno(ip)) return res.status(429).json({ error: "Troppi tentativi. Riprova tra qualche minuto." });
  const b = req.body || {};
  const email = str(b.email, 120).toLowerCase();
  const password = typeof b.password === "string" ? b.password.slice(0, 100) : "";
  const u = leggi("utenti.json").find((x) => x.email === email);
  const giusta = await passwordGiusta(password, u ? u.pass : HASH_FINTO);
  if (!u || !giusta) {
    limAccessi.aggiungi(ip);
    return res.status(401).json({ error: "E-mail o password non corrette" });
  }
  if (u.bloccato) return res.status(403).json({ error: "Questo account è sospeso. Scrivi a Plutone per informazioni." });
  limAccessi.azzera(ip);
  accedi(req, res, u);
  res.json({ ok: true, utente: { nome: u.nome, email: u.email } });
});

app.post("/api/esci", (req, res) => {
  impostaCookie(req, res, COOKIE_U, "", 0);
  res.json({ ok: true });
});

app.get("/api/io", (req, res) => {
  const u = utenteCorrente(req);
  res.json({ utente: u ? { nome: u.nome, email: u.email, telefono: u.telefono } : null });
});

app.post("/api/password", richiediUtente, async (req, res) => {
  const b = req.body || {};
  const nuova = typeof b.nuova === "string" ? b.nuova : "";
  if (nuova.length < 8 || nuova.length > 100) return res.status(400).json({ error: "La nuova password deve avere almeno 8 caratteri" });
  if (!(await passwordGiusta(typeof b.attuale === "string" ? b.attuale : "", req.utente.pass))) {
    return res.status(401).json({ error: "La password attuale non è corretta" });
  }
  const pass = await cifraPassword(nuova);
  const utenti = leggi("utenti.json");
  const u = utenti.find((x) => x.id === req.utente.id);
  if (!u) return res.status(404).json({ error: "Account non trovato" });
  u.pass = pass;
  scrivi("utenti.json", utenti);
  res.json({ ok: true });
});

// ---------- proprietari: i propri annunci
app.get("/api/miei-annunci", richiediUtente, (req, res) => {
  const lista = leggi("annunci.json").filter((a) => a.ownerId === req.utente.id);
  lista.sort((a, b) => String(b.creato).localeCompare(String(a.creato)));
  res.json(lista.map(delProprietario));
});

app.post("/api/miei-annunci", richiediUtente, (req, res) => {
  const { dati, errore } = pulisciAnnuncio(req.body || {}, req.utente);
  if (errore) return res.status(400).json({ error: errore });
  const lista = leggi("annunci.json");
  if (lista.filter((a) => a.ownerId === req.utente.id).length >= 30) {
    return res.status(400).json({ error: "Hai raggiunto il numero massimo di annunci" });
  }
  const ora = new Date().toISOString();
  const a = { id: nuovoId(), ownerId: req.utente.id, ...dati, stato: "in_attesa", nota: "", creato: ora, aggiornato: ora, approvatoIl: "" };
  lista.push(a);
  scrivi("annunci.json", lista);
  res.json(delProprietario(a));
});

app.put("/api/miei-annunci/:id", richiediUtente, (req, res) => {
  const lista = leggi("annunci.json");
  const a = lista.find((x) => x.id === req.params.id && x.ownerId === req.utente.id);
  if (!a) return res.status(404).json({ error: "Annuncio non trovato" });
  const { dati, errore } = pulisciAnnuncio(req.body || {}, req.utente);
  if (errore) return res.status(400).json({ error: errore });
  eliminaFile(a.foto.filter((f) => !dati.foto.includes(f)));
  Object.assign(a, dati, { stato: "in_attesa", nota: "", aggiornato: new Date().toISOString(), approvatoIl: "" }); // dopo ogni modifica torna da approvare
  scrivi("annunci.json", lista);
  res.json(delProprietario(a));
});

app.delete("/api/miei-annunci/:id", richiediUtente, (req, res) => {
  const lista = leggi("annunci.json");
  const a = lista.find((x) => x.id === req.params.id && x.ownerId === req.utente.id);
  if (!a) return res.status(404).json({ error: "Annuncio non trovato" });
  scrivi("annunci.json", lista.filter((x) => x !== a));
  eliminaFile(a.foto);
  res.json({ ok: true });
});

// ---------- caricamento foto (solo utenti registrati)
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS,
    filename: (req, file, cb) => {
      const ext = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" }[file.mimetype];
      cb(null, `${req.utente.id}_${crypto.randomBytes(8).toString("hex")}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(null, ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)),
});
app.post("/api/foto", richiediUtente, (req, res) => {
  if (limFoto.pieno(req.ip)) return res.status(429).json({ error: "Troppi caricamenti, riprova più tardi" });
  const gia = fs.readdirSync(UPLOADS).filter((f) => f.startsWith(req.utente.id + "_")).length;
  if (gia >= MAX_FOTO_PER_UTENTE) return res.status(400).json({ error: "Hai raggiunto il limite di foto caricate" });
  upload.single("foto")(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "La foto supera i 5 MB" : "Caricamento non riuscito" });
    if (!req.file) return res.status(400).json({ error: "Formato non supportato (usa JPG, PNG o WebP)" });
    limFoto.aggiungi(req.ip);
    res.json({ nome: req.file.filename, url: "/uploads/" + req.file.filename });
  });
});

// ---------- backend di Plutone (/gestione): solo con le nostre credenziali
app.get("/api/gestione/stato", (req, res) => res.json({ attivo: ADMIN_ON, autenticato: adminCorrente(req) }));

app.post("/api/gestione/accesso", (req, res) => {
  if (!ADMIN_ON) return res.status(503).json({ error: "Backend disattivato: imposta ADMIN_USER e ADMIN_PASSWORD (almeno 10 caratteri)" });
  const ip = req.ip;
  if (limAdmin.pieno(ip)) return res.status(429).json({ error: "Troppi tentativi. Riprova tra qualche minuto." });
  const b = req.body || {};
  const okUtente = uguali(str(b.utente, 100), ADMIN_USER);
  const okPassword = uguali(typeof b.password === "string" ? b.password.slice(0, 200) : "", ADMIN_PASSWORD);
  if (!(okUtente && okPassword)) {
    limAdmin.aggiungi(ip);
    return res.status(401).json({ error: "Credenziali errate" });
  }
  limAdmin.azzera(ip);
  impostaCookie(req, res, COOKIE_A, firma({ r: "a", exp: Date.now() + ADMIN_ORE * 3600 * 1000 }), ADMIN_ORE * 3600);
  res.json({ ok: true });
});

app.post("/api/gestione/esci", (req, res) => {
  impostaCookie(req, res, COOKIE_A, "", 0);
  res.json({ ok: true });
});

app.get("/api/gestione/annunci", richiediAdmin, (req, res) => {
  const utenti = new Map(leggi("utenti.json").map((u) => [u.id, u]));
  const lista = leggi("annunci.json").map((a) => {
    const u = utenti.get(a.ownerId);
    return {
      ...delProprietario(a),
      proprietario: u ? { id: u.id, nome: u.nome, email: u.email, telefono: u.telefono, bloccato: u.bloccato } : null,
    };
  });
  lista.sort((a, b) => String(b.aggiornato).localeCompare(String(a.aggiornato)));
  res.json(lista);
});

app.post("/api/gestione/annunci/:id/stato", richiediAdmin, (req, res) => {
  const b = req.body || {};
  if (!STATI.includes(b.stato)) return res.status(400).json({ error: "Stato non valido" });
  const lista = leggi("annunci.json");
  const a = lista.find((x) => x.id === req.params.id);
  if (!a) return res.status(404).json({ error: "Annuncio non trovato" });
  a.stato = b.stato;
  a.nota = b.stato === "rifiutato" || b.stato === "nascosto" ? str(b.nota, 300) : "";
  if (b.stato === "approvato") a.approvatoIl = new Date().toISOString();
  scrivi("annunci.json", lista);
  res.json(delProprietario(a));
});

app.delete("/api/gestione/annunci/:id", richiediAdmin, (req, res) => {
  const lista = leggi("annunci.json");
  const a = lista.find((x) => x.id === req.params.id);
  if (!a) return res.status(404).json({ error: "Annuncio non trovato" });
  scrivi("annunci.json", lista.filter((x) => x !== a));
  eliminaFile(a.foto);
  res.json({ ok: true });
});

app.get("/api/gestione/utenti", richiediAdmin, (req, res) => {
  const annunci = leggi("annunci.json");
  const lista = leggi("utenti.json").map((u) => ({
    id: u.id, nome: u.nome, email: u.email, telefono: u.telefono, creato: u.creato, bloccato: Boolean(u.bloccato),
    annunci: annunci.filter((a) => a.ownerId === u.id).length,
  }));
  lista.sort((a, b) => String(b.creato).localeCompare(String(a.creato)));
  res.json(lista);
});

app.patch("/api/gestione/utenti/:id", richiediAdmin, (req, res) => {
  const utenti = leggi("utenti.json");
  const u = utenti.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: "Utente non trovato" });
  u.bloccato = Boolean(req.body && req.body.bloccato);
  scrivi("utenti.json", utenti);
  res.json({ ok: true, bloccato: u.bloccato });
});

// password temporanea da comunicare al proprietario (non c'è l'invio automatico di e-mail)
app.post("/api/gestione/utenti/:id/password", richiediAdmin, async (req, res) => {
  const alfabeto = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let temporanea = "";
  for (let i = 0; i < 10; i++) temporanea += alfabeto[crypto.randomInt(alfabeto.length)];
  const pass = await cifraPassword(temporanea);
  const utenti = leggi("utenti.json");
  const u = utenti.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: "Utente non trovato" });
  u.pass = pass;
  scrivi("utenti.json", utenti);
  res.json({ ok: true, password: temporanea });
});

app.delete("/api/gestione/utenti/:id", richiediAdmin, (req, res) => {
  const utenti = leggi("utenti.json");
  if (!utenti.some((x) => x.id === req.params.id)) return res.status(404).json({ error: "Utente non trovato" });
  const annunci = leggi("annunci.json");
  const suoi = annunci.filter((a) => a.ownerId === req.params.id);
  scrivi("annunci.json", annunci.filter((a) => a.ownerId !== req.params.id));
  scrivi("utenti.json", utenti.filter((x) => x.id !== req.params.id));
  eliminaFile(suoi.flatMap((a) => a.foto));
  res.json({ ok: true });
});

app.use("/api", (req, res) => res.status(404).json({ error: "Non trovato" }));

// ---------- pagine
app.use("/uploads", express.static(UPLOADS, { index: false, dotfiles: "deny" }));
app.use(express.static(PUBLIC, { extensions: ["html"] }));
app.use((req, res) => res.status(404).sendFile(path.join(PUBLIC, "404.html")));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.type === "entity.parse.failed") return res.status(400).json({ error: "Richiesta non valida" });
  console.error(err);
  res.status(500).json({ error: "Errore del server" });
});

pulisciFotoOrfane();
setInterval(pulisciFotoOrfane, 6 * 3600 * 1000).unref();

app.listen(PORT, () => {
  console.log(`Piattaforma Plutone: http://localhost:${PORT}`);
  console.log(ADMIN_ON
    ? `Backend:            http://localhost:${PORT}/gestione/`
    : "ATTENZIONE: backend disattivato. Imposta ADMIN_USER e ADMIN_PASSWORD (almeno 10 caratteri) nel file .env");
});
