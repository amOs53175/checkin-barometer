import { DurableObject } from "cloudflare:workers";

// Muss zur Anzahl der Antworten in app.js passen, solange sie dort fest vorgegeben sind.
const ANZAHL_ANTWORTEN = 4;
const GERAET_MUSTER = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export default {
  async fetch(request, env) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Speicher des Check-in-Barometers", { status: 426 });
    }
    if (request.headers.get("Origin") !== env.ERLAUBTE_SEITE) {
      return new Response("Nicht erlaubt", { status: 403 });
    }
    // Vorerst gibt es nur eine gemeinsame Umfrage. Sie wird in der EU gespeichert.
    // Nur die lokale Testumgebung von Cloudflare kennt diese Einstellung nicht.
    const umfragen = env.LOKALER_TEST ? env.UMFRAGEN : env.UMFRAGEN.jurisdiction("eu");
    return umfragen.get(umfragen.idFromName("gemeinsam")).fetch(request);
  },
};

// Eine Umfrage mit ihren Stimmen. Nach außen geht nur die Gesamtzahl,
// und jedes Gerät erfährt zusätzlich seine eigene Antwort.
export class Umfrage extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS stimmen (geraet TEXT PRIMARY KEY, antwort INTEGER NOT NULL)");
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  // Nachricht vom Gerät: { geraet } fragt den Stand ab, { geraet, antwort } stimmt ab.
  webSocketMessage(ws, text) {
    let nachricht;
    try {
      nachricht = JSON.parse(text);
    } catch {
      return;
    }
    const { geraet, antwort } = nachricht ?? {};
    if (typeof geraet !== "string" || !GERAET_MUSTER.test(geraet)) return;

    if (antwort !== undefined) {
      if (!Number.isInteger(antwort) || antwort < 0 || antwort >= ANZAHL_ANTWORTEN) return;
      const vorher = this.gesamt();
      this.sql.exec(
        "INSERT INTO stimmen (geraet, antwort) VALUES (?, ?) ON CONFLICT (geraet) DO UPDATE SET antwort = excluded.antwort",
        geraet,
        antwort,
      );
      if (this.gesamt() !== vorher) this.anAlle({ gesamt: this.gesamt() });
    }

    const [eigene] = this.sql.exec("SELECT antwort FROM stimmen WHERE geraet = ?", geraet).toArray();
    ws.send(JSON.stringify({ gesamt: this.gesamt(), eigene: eigene?.antwort ?? null }));
  }

  gesamt() {
    return this.sql.exec("SELECT COUNT(*) AS anzahl FROM stimmen").one().anzahl;
  }

  anAlle(stand) {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(JSON.stringify(stand));
      } catch {
        // Gerät ist gerade nicht mehr verbunden.
      }
    }
  }
}
