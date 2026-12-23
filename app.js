// Frage und Antworten sind vorerst fest vorgegeben (2 bis 10 Antworten).
// Ändert sich die Anzahl, auch ANZAHL_ANTWORTEN in worker/index.js anpassen.
const FRAGE = "Mit welcher Energie kommst du gerade in die Retro?";
const ANTWORTEN = [
  "Voller Akku",
  "Halb voll",
  "Fast leer",
  "Gedanklich noch woanders",
];

// Adresse des gemeinsamen Speichers. Sie ist öffentlich und kein Geheimnis.
const SPEICHER = location.hostname === "localhost"
  ? "ws://localhost:8787"
  : "wss://checkin-barometer.nuno-pais.workers.dev";

document.getElementById("frage").textContent = FRAGE;

const liste = document.getElementById("antworten");
const meldung = document.getElementById("meldung");
const anzahl = document.getElementById("anzahl");

const geraet = geraeteKennung();
let verbindung = null;
let lebtNoch = false;
let gezaehlt = null; // Antwort, die der Speicher bestätigt hat
let offen = null; // angeklickte Antwort, die noch nicht bestätigt ist

ANTWORTEN.forEach((antwort, nummer) => {
  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.textContent = antwort;
  knopf.addEventListener("click", () => {
    offen = nummer;
    anzeigen();
    senden({ geraet, antwort: nummer });
  });
  liste.append(knopf);
});

anzeigen();
verbinden();
setInterval(verbindungPruefen, 10000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) verbindungPruefen();
});

// Zufällige Kennung, damit jedes Gerät nur eine Stimme hat. Sie enthält nichts Persönliches.
function geraeteKennung() {
  const neu = crypto.randomUUID();
  try {
    const vorhanden = localStorage.getItem("geraet");
    if (vorhanden) return vorhanden;
    localStorage.setItem("geraet", neu);
  } catch {
    // Browser erlaubt kein Speichern: Die Kennung gilt dann nur bis zum Neuladen.
  }
  return neu;
}

function verbinden() {
  const neue = new WebSocket(SPEICHER);
  verbindung = neue;
  neue.addEventListener("open", () => {
    lebtNoch = true;
    senden(offen === null ? { geraet } : { geraet, antwort: offen });
  });
  neue.addEventListener("message", (ereignis) => {
    lebtNoch = true;
    if (ereignis.data !== "pong") uebernehmen(JSON.parse(ereignis.data));
  });
  neue.addEventListener("close", () => {
    if (verbindung === neue) verbindungVerloren();
  });
}

function verbindungVerloren() {
  verbindung = null;
  anzeigen();
  setTimeout(() => {
    if (!verbindung) verbinden();
  }, 2000);
}

// Erkennt auch Verbindungen, die unbemerkt abgerissen sind, zum Beispiel im Ruhezustand.
function verbindungPruefen() {
  if (verbindung?.readyState !== WebSocket.OPEN) return;
  if (lebtNoch) {
    lebtNoch = false;
    verbindung.send("ping");
  } else {
    const alte = verbindung;
    verbindungVerloren();
    alte.close();
  }
}

function senden(nachricht) {
  if (verbindung?.readyState === WebSocket.OPEN) verbindung.send(JSON.stringify(nachricht));
}

function uebernehmen(stand) {
  anzahl.textContent = stand.gesamt === 1 ? "1 Stimme abgegeben" : `${stand.gesamt} Stimmen abgegeben`;
  if ("eigene" in stand) {
    gezaehlt = stand.eigene;
    if (offen === gezaehlt) offen = null;
  }
  anzeigen();
}

function anzeigen() {
  const markiert = offen ?? gezaehlt;
  [...liste.children].forEach((knopf, nummer) => {
    knopf.setAttribute("aria-pressed", String(nummer === markiert));
  });

  let text = "";
  if (verbindung?.readyState !== WebSocket.OPEN) {
    text = "Verbindung wird aufgebaut …";
  } else if (offen !== null) {
    text = "Deine Antwort wird gesendet …";
  } else if (gezaehlt !== null) {
    text = "Danke, deine Antwort ist gezählt.";
  }
  if (meldung.textContent !== text) meldung.textContent = text;
}
