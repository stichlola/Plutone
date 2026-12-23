// ANTEPRIMA: finto server che gira nel browser, con dati di esempio.
// Sostituisce le chiamate /api/... della piattaforma vera. Non invia nulla a nessun server.
// I dati restano solo in questo browser (localStorage) e si azzerano con "Ripristina".
(function () {
  "use strict";
  var P = "/anteprima-piattaforma/";
  var KEY = "plutone-anteprima-v1";
  var IMG = "/assets/img/clienti_page/";
  var EMAIL = "plutone.treviso@gmail.com";
  var realFetch = window.fetch.bind(window);
  var fotoCaricate = {}; // nome -> url (solo in questa visita)

  function hex(n) { var s = ""; while (s.length < n) s += Math.floor(Math.random() * 16).toString(16); return s; }
  function fa(giorni) { return new Date(Date.now() - giorni * 86400000).toISOString(); }
  function ann(id, u, tipo, titolo, indirizzo, mq, descrizione, foto, stato, giorni) {
    return { id: id, ownerId: u.id, tipo: tipo, titolo: titolo, indirizzo: indirizzo, mq: mq, descrizione: descrizione, canone: "", foto: foto, stato: stato, nota: "", creato: fa(giorni + 1), aggiornato: fa(giorni), approvatoIl: stato === "approvato" ? fa(giorni) : "" };
  }
  function ft(nome, file) { return { nome: nome, url: IMG + file }; }

  function iniziale() {
    var u1 = { id: "u-esempio-1", nome: "Proprietario di esempio", email: "proprietario@esempio.it", telefono: "", creato: fa(30), bloccato: false };
    var u2 = { id: "u-esempio-2", nome: "Seconda attività di esempio", email: "negozio@esempio.it", telefono: "", creato: fa(12), bloccato: false };
    return {
      sessione: null, admin: false, utenti: [u1, u2],
      annunci: [
        ann("a1b2c3d4e5f60718", u1, "locale", "Locale luminoso in centro storico", "Zona Calmaggiore, Treviso", "70", "Ampio locale al piano strada con due vetrine sul passaggio. Impianti a norma, pronto per essere allestito come negozio, showroom o atelier.", [ft("s1_a", "Boutique_Calmaggiore.png")], "approvato", 12),
        ann("b2c3d4e5f6071829", u1, "locale", "Spazio ad arco in galleria", "Galleria San Leonardo, Treviso", "95", "Spazio commerciale in galleria coperta, con grande passaggio pedonale. Adatto a un'attività artigianale o a un pop-up store di più mesi.", [ft("s1_b", "Galleria_SanLeonardo.png")], "approvato", 8),
        ann("c3d4e5f607182930", u2, "locale", "Negozio con retro e magazzino", "Zona stazione, Treviso", "55", "Negozio con ampio retro utilizzabile come magazzino o laboratorio. Ingresso comodo e vetrina ad angolo.", [ft("s2_a", "Spazio_Commerciale.jpeg")], "in_attesa", 1),
        ann("d4e5f60718293041", u1, "vetrina", "Vetrina espositiva su strada pedonale", "Via Calmaggiore, Treviso", "", "Vetrina affacciata sulla via più frequentata del centro. Ideale per esporre prodotti, opere o una piccola collezione stagionale.", [ft("s1_c", "Vetrina_Espositiva.jpeg")], "approvato", 5),
        ann("e5f6071829304152", u2, "vetrina", "Vetrina dell'ex pescheria", "Zona Pescheria, Treviso", "", "Vetrina storica con struttura in vetro e ferro. Dà sulla zona della Pescheria, molto frequentata da turisti e residenti.", [ft("s2_b", "Vetrina_Pescheria.png")], "approvato", 3),
        ann("f607182930415263", u2, "vetrina", "Vetrina angolare su borgo", "Borgo Cavour, Treviso", "", "Vetrina d'angolo visibile da due lati, con buona illuminazione serale. Disponibile per esposizioni di breve o lunga durata.", [ft("s2_c", "Vetrina_Espositiva.jpeg")], "in_attesa", 0),
      ],
    };
  }

  var S;
  function carica() {
    try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
    if (!S || !S.annunci) S = iniziale();
    S.annunci.forEach(function (a) { a.foto = a.foto.filter(function (f) { return f.url.indexOf("blob:") !== 0 || fotoCaricate[f.nome]; }); });
  }
  function salva() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* resta in memoria */ } }
  carica();

  // ---------- come il server vero
  function pubblico(a) {
    return { id: a.id, rif: a.id.slice(0, 8).toUpperCase(), tipo: a.tipo, titolo: a.titolo, indirizzo: a.indirizzo, mq: a.mq, descrizione: a.descrizione, canone: a.canone, foto: a.foto.map(function (f) { return f.url; }), data: a.approvatoIl || a.aggiornato };
  }
  function delProprietario(a) {
    var o = pubblico(a);
    o.fotoNomi = a.foto.map(function (f) { return f.nome; });
    o.stato = a.stato; o.nota = a.nota || ""; o.creato = a.creato; o.aggiornato = a.aggiornato;
    return o;
  }
  function trova(id) { return S.annunci.filter(function (a) { return a.id === id; })[0]; }
  function utenteCorrente() {
    var u = S.utenti.filter(function (x) { return x.id === S.sessione; })[0];
    return u && !u.bloccato ? u : null;
  }
  var testo = function (v, max) { return typeof v === "string" ? v.trim().slice(0, max) : ""; };

  function pulisci(b, u, esistente) {
    var tipo = b.tipo === "vetrina" || b.tipo === "locale" ? b.tipo : "";
    var titolo = testo(b.titolo, 100), indirizzo = testo(b.indirizzo, 140);
    var mq = testo(b.mq, 10).replace(",", ".");
    var descrizione = testo(b.descrizione, 1500), canone = testo(b.canone, 80);
    var nomi = Array.isArray(b.foto) ? b.foto : [];
    if (!tipo) return { errore: "Scegli se è un locale intero o una vetrina" };
    if (titolo.length < 3) return { errore: "Scrivi un titolo (almeno 3 caratteri)" };
    if (indirizzo.length < 3) return { errore: "Indica la zona o l'indirizzo" };
    if (mq && !/^\d{1,5}(\.\d{1,2})?$/.test(mq)) return { errore: "I metri quadri devono essere un numero" };
    if (tipo === "locale" && !mq) return { errore: "Indica i metri quadri del locale" };
    if (descrizione.length < 20) return { errore: "Descrivi lo spazio in almeno 20 caratteri" };
    if (nomi.length > 5) return { errore: "Puoi aggiungere al massimo 5 foto" };
    var foto = [];
    for (var i = 0; i < nomi.length; i++) {
      var f = (esistente ? esistente.foto.filter(function (x) { return x.nome === nomi[i]; })[0] : null) || (fotoCaricate[nomi[i]] ? { nome: nomi[i], url: fotoCaricate[nomi[i]] } : null);
      if (!f) return { errore: "Una delle foto non è valida: caricala di nuovo" };
      foto.push(f);
    }
    return { dati: { tipo: tipo, titolo: titolo, indirizzo: indirizzo, mq: mq, descrizione: descrizione, canone: canone, foto: foto } };
  }

  function gestisci(m, p, b, file) {
    var mm, a, u;
    if (p === "/api/config") return [200, { email: EMAIL }];

    // pubblico
    if (p === "/api/spazi" && m === "GET") {
      return [200, S.annunci.filter(function (x) { return x.stato === "approvato"; })
        .sort(function (x, y) { return String(y.approvatoIl).localeCompare(String(x.approvatoIl)); }).map(pubblico)];
    }
    if ((mm = p.match(/^\/api\/spazi\/([a-f0-9]+)$/))) {
      a = trova(mm[1]);
      if (!a || a.stato !== "approvato") return [404, { error: "Spazio non trovato o non più disponibile" }];
      return [200, pubblico(a)];
    }

    // proprietari
    if (p === "/api/io") { u = utenteCorrente(); return [200, { utente: u ? { nome: u.nome, email: u.email, telefono: u.telefono } : null }]; }
    if (p === "/api/registrazione" && m === "POST") {
      var nome = testo(b.nome, 100), email = testo(b.email, 120).toLowerCase(), tel = testo(b.telefono, 30), pw = typeof b.password === "string" ? b.password : "";
      if (nome.length < 2) return [400, { error: "Scrivi il tuo nome (o quello dell'azienda)" }];
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return [400, { error: "E-mail non valida" }];
      if (tel && !/^[\d\s+().\-/]{6,30}$/.test(tel)) return [400, { error: "Numero di telefono non valido" }];
      if (pw.length < 8) return [400, { error: "La password deve avere almeno 8 caratteri" }];
      if (b.privacy !== true) return [400, { error: "Per registrarti devi accettare l'informativa sulla privacy" }];
      if (S.utenti.some(function (x) { return x.email === email; })) return [409, { error: "Esiste già un account con questa e-mail. Prova ad accedere." }];
      u = { id: "u-" + hex(10), nome: nome, email: email, telefono: tel, creato: new Date().toISOString(), bloccato: false };
      S.utenti.push(u); S.sessione = u.id; salva();
      return [200, { ok: true, utente: { nome: u.nome, email: u.email } }];
    }
    if (p === "/api/accesso" && m === "POST") {
      var em = testo(b.email, 120).toLowerCase();
      if (!em || !b.password) return [401, { error: "E-mail o password non corrette" }];
      u = S.utenti.filter(function (x) { return x.email === em; })[0] || S.utenti[0];
      if (u.bloccato) return [403, { error: "Questo account è sospeso. Scrivi a Plutone per informazioni." }];
      S.sessione = u.id; salva();
      return [200, { ok: true, utente: { nome: u.nome, email: u.email } }];
    }
    if (p === "/api/esci") { S.sessione = null; salva(); return [200, { ok: true }]; }
    if (p === "/api/password" && m === "POST") {
      if (!utenteCorrente()) return [401, { error: "Accedi per continuare" }];
      if (typeof b.nuova !== "string" || b.nuova.length < 8) return [400, { error: "La nuova password deve avere almeno 8 caratteri" }];
      return [200, { ok: true }];
    }

    // i miei annunci
    if (p.indexOf("/api/miei-annunci") === 0 || p === "/api/foto") {
      u = utenteCorrente();
      if (!u) return [401, { error: "Accedi per continuare" }];
    }
    if (p === "/api/foto" && m === "POST") {
      if (!file || ["image/jpeg", "image/png", "image/webp"].indexOf(file.type) < 0) return [400, { error: "Formato non supportato (usa JPG, PNG o WebP)" }];
      if (file.size > 5 * 1024 * 1024) return [400, { error: "La foto supera i 5 MB" }];
      var nomeFoto = hex(16) + "_" + hex(16) + ".jpg", url = URL.createObjectURL(file);
      fotoCaricate[nomeFoto] = url;
      return [200, { nome: nomeFoto, url: url }];
    }
    if (p === "/api/miei-annunci" && m === "GET") {
      return [200, S.annunci.filter(function (x) { return x.ownerId === u.id; }).sort(function (x, y) { return String(y.creato).localeCompare(String(x.creato)); }).map(delProprietario)];
    }
    if (p === "/api/miei-annunci" && m === "POST") {
      var r1 = pulisci(b, u, null);
      if (r1.errore) return [400, { error: r1.errore }];
      a = Object.assign({ id: hex(16), ownerId: u.id }, r1.dati, { stato: "in_attesa", nota: "", creato: new Date().toISOString(), aggiornato: new Date().toISOString(), approvatoIl: "" });
      S.annunci.push(a); salva();
      return [200, delProprietario(a)];
    }
    if ((mm = p.match(/^\/api\/miei-annunci\/([a-f0-9]+)$/))) {
      a = trova(mm[1]);
      if (!a || a.ownerId !== u.id) return [404, { error: "Annuncio non trovato" }];
      if (m === "PUT") {
        var r2 = pulisci(b, u, a);
        if (r2.errore) return [400, { error: r2.errore }];
        Object.assign(a, r2.dati, { stato: "in_attesa", nota: "", aggiornato: new Date().toISOString(), approvatoIl: "" });
        salva();
        return [200, delProprietario(a)];
      }
      if (m === "DELETE") { S.annunci = S.annunci.filter(function (x) { return x !== a; }); salva(); return [200, { ok: true }]; }
    }

    // backend di Plutone
    if (p === "/api/gestione/stato") return [200, { attivo: true, autenticato: S.admin }];
    if (p === "/api/gestione/accesso" && m === "POST") {
      if (!testo(b.utente, 100) || !b.password) return [401, { error: "Credenziali errate" }];
      S.admin = true; salva();
      return [200, { ok: true }];
    }
    if (p === "/api/gestione/esci") { S.admin = false; salva(); return [200, { ok: true }]; }
    if (p.indexOf("/api/gestione/") === 0 && !S.admin) return [401, { error: "Accesso richiesto" }];

    if (p === "/api/gestione/annunci" && m === "GET") {
      return [200, S.annunci.map(function (x) {
        var o = delProprietario(x), pr = S.utenti.filter(function (y) { return y.id === x.ownerId; })[0];
        o.proprietario = pr ? { id: pr.id, nome: pr.nome, email: pr.email, telefono: pr.telefono, bloccato: pr.bloccato } : null;
        return o;
      }).sort(function (x, y) { return String(y.aggiornato).localeCompare(String(x.aggiornato)); })];
    }
    if ((mm = p.match(/^\/api\/gestione\/annunci\/([a-f0-9]+)\/stato$/)) && m === "POST") {
      a = trova(mm[1]);
      if (!a) return [404, { error: "Annuncio non trovato" }];
      if (["in_attesa", "approvato", "rifiutato", "nascosto"].indexOf(b.stato) < 0) return [400, { error: "Stato non valido" }];
      a.stato = b.stato;
      a.nota = b.stato === "rifiutato" || b.stato === "nascosto" ? testo(b.nota, 300) : "";
      if (b.stato === "approvato") a.approvatoIl = new Date().toISOString();
      salva();
      return [200, delProprietario(a)];
    }
    if ((mm = p.match(/^\/api\/gestione\/annunci\/([a-f0-9]+)$/)) && m === "DELETE") {
      a = trova(mm[1]);
      if (!a) return [404, { error: "Annuncio non trovato" }];
      S.annunci = S.annunci.filter(function (x) { return x !== a; }); salva();
      return [200, { ok: true }];
    }
    if (p === "/api/gestione/utenti" && m === "GET") {
      return [200, S.utenti.map(function (x) {
        return { id: x.id, nome: x.nome, email: x.email, telefono: x.telefono, creato: x.creato, bloccato: !!x.bloccato, annunci: S.annunci.filter(function (y) { return y.ownerId === x.id; }).length };
      }).sort(function (x, y) { return String(y.creato).localeCompare(String(x.creato)); })];
    }
    if ((mm = p.match(/^\/api\/gestione\/utenti\/([\w-]+)(\/password)?$/))) {
      u = S.utenti.filter(function (x) { return x.id === mm[1]; })[0];
      if (!u) return [404, { error: "Utente non trovato" }];
      if (mm[2] && m === "POST") {
        var al = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", t = "";
        for (var i = 0; i < 10; i++) t += al.charAt(Math.floor(Math.random() * al.length));
        return [200, { ok: true, password: t }];
      }
      if (m === "PATCH") { u.bloccato = !!b.bloccato; salva(); return [200, { ok: true, bloccato: u.bloccato }]; }
      if (m === "DELETE") {
        S.annunci = S.annunci.filter(function (x) { return x.ownerId !== u.id; });
        S.utenti = S.utenti.filter(function (x) { return x !== u; });
        if (S.sessione === u.id) S.sessione = null;
        salva();
        return [200, { ok: true }];
      }
    }
    return [404, { error: "Non trovato" }];
  }

  window.fetch = function (url, init) {
    var u = typeof url === "string" ? url : (url && url.url) || "";
    if (u.indexOf("/api/") !== 0) return realFetch(url, init);
    init = init || {};
    var m = (init.method || "GET").toUpperCase(), body = {}, file = null;
    if (init.body instanceof FormData) file = init.body.get("foto");
    else if (typeof init.body === "string") { try { body = JSON.parse(init.body); } catch (e) { body = {}; } }
    var out;
    try { out = gestisci(m, u.split("?")[0], body, file); }
    catch (e) { out = [500, { error: "Errore nell'anteprima" }]; }
    return new Promise(function (ok) {
      setTimeout(function () {
        ok(new Response(JSON.stringify(out[1]), { status: out[0], headers: { "Content-Type": "application/json" } }));
      }, 120);
    });
  };

  // ---------- fascia in alto
  var fascia = document.createElement("div");
  fascia.setAttribute("style", "background:#ffda6a;color:#07284a;font:14px/1.5 'Open Sans',Arial,sans-serif;padding:8px 16px;text-align:center");
  fascia.innerHTML = "<strong>ANTEPRIMA</strong> con dati di esempio: nulla viene salvato su un server. " +
    "<a href='" + P + "index.html'>Vista pubblica</a> · <a href='" + P + "area.html'>Area proprietari</a> (accedi con qualsiasi e-mail e password) · " +
    "<a href='" + P + "gestione/index.html'>Backend</a> (qualsiasi utente e password) · <a href='#' id='demo-reset'>Ripristina</a>";
  document.body.insertBefore(fascia, document.body.firstChild);
  document.getElementById("demo-reset").addEventListener("click", function (e) {
    e.preventDefault();
    try { localStorage.removeItem(KEY); } catch (x) { /* niente */ }
    location.href = P + "index.html";
  });
})();
