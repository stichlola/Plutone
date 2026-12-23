// Vista pubblica: spazi approvati, divisi in locali interi e vetrine
"use strict";

function schedaSpazio(s) {
  const dati = [formatoMq(s.mq), s.canone ? esc(s.canone) : ""].filter(Boolean).map((d) => `<span>${d}</span>`).join("");
  return `<a class="spazio" href="${P}spazio.html?id=${encodeURIComponent(s.id)}">
    ${fotoHtml(s.foto[0], ETICHETTA_TIPO[s.tipo], s.titolo)}
    <div class="body">
      <span class="tag">${esc(ETICHETTA_TIPO[s.tipo])}</span>
      <h3>${esc(s.titolo)}</h3>
      <div class="where">${SVG_PIN}${esc(s.indirizzo)}</div>
      ${dati ? `<div class="dati">${dati}</div>` : ""}
      <p>${esc(s.descrizione)}</p>
      <span class="link-arrow">Scopri lo spazio <span class="arrow">→</span></span>
    </div>
  </a>`;
}

function riempi(idGriglia, lista, messaggio) {
  const g = $(idGriglia);
  if (!lista.length) {
    g.style.display = "block";
    g.innerHTML = `<div class="vuoto"><strong>Per ora niente</strong>${esc(messaggio)}</div>`;
    return;
  }
  g.innerHTML = lista.map(schedaSpazio).join("");
  gestisciFoto(g);
}

api("/api/spazi")
  .then((spazi) => {
    riempi("#griglia-locali", spazi.filter((s) => s.tipo === "locale"), "Al momento non ci sono locali interi disponibili. Torna a trovarci presto.");
    riempi("#griglia-vetrine", spazi.filter((s) => s.tipo === "vetrina"), "Al momento non ci sono vetrine disponibili. Torna a trovarci presto.");
  })
  .catch((e) => {
    for (const id of ["#griglia-locali", "#griglia-vetrine"]) {
      $(id).style.display = "block";
      $(id).innerHTML = `<div class="vuoto">${esc(e.message)}</div>`;
    }
  });
