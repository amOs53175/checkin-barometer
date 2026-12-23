import { DurableObject } from "cloudflare:workers";

// Muss zur Anzahl der Antworten in app.js passen, solange sie dort fest vorgegeben sind.
const ANZAHL_ANTWORTEN = 4;
const GERAET_MUSTER = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const UMFRAGE_PFAD = /^\/umfragen\/([0-9a-f]{20})$/;

// POST /umfragen          startet eine Umfrage und liefert Kennung und Moderator-Geheimnis
// WebSocket /umfragen/ID  verbindet ein Gerät mit einer Umfrage
export default {
  async fetch(request, env) {
    if (request.headers.get("Origin") !== env.ERLAUBTE_SEITE) {
      return new Response("Nicht erlaubt", { status: 403 });
    }
    // Umfragen werden in der EU gespeichert.
    // Nur die lokale Testumgebung von Cloudflare kennt diese Einstellung nicht.
    const umfragen = env.LOKALER_TEST ? env.UMFRAGEN : env.UMFRAGEN.jurisdiction("eu");
    const { pathname } = new URL(request.url);

    if (request.method === "POST" && pathname === "/umfragen") {
      const id = zufall(10);
      const geheimnis = zufall(32);
      await umfragen.get(umfragen.idFromName(id)).anlegen(await pruefwert(geheimnis));
      return Response.json(
        { id, geheimnis },
        { headers: { "Access-Control-Allow-Origin": env.ERLAUBTE_SEITE } },
      );
    }

    const [, id] = pathname.match(UMFRAGE_PFAD) ?? [];
    if (id && request.headers.get("Upgrade") === "websocket") {
      return umfragen.get(umfragen.idFromName(id)).fetch(request);
    }
    return new Response("Nicht gefunden", { status: 404 });
  },
};

// Eine Umfrage mit ihren Stimmen. Nach außen geht nur die Gesamtzahl,
// und jedes Gerät erfährt zusätzlich seine eigene Antwort.
export class Umfrage extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  // Gespeichert wird nur ein Prüfwert. Das Geheimnis selbst kennt nur der Moderator.
  anlegen(moderatorPruefwert) {
    this.sql.exec("CREATE TABLE stimmen (geraet TEXT PRIMARY KEY, antwort INTEGER NOT NULL)");
    this.ctx.storage.kv.put("moderator", moderatorPruefwert);
  }

  fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    if (this.ctx.storage.kv.get("moderator") === undefined) {
      server.accept();
      server.close(4404, "Umfrage nicht gefunden");
    } else {
      this.ctx.acceptWebSocket(server);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // Nachricht vom Gerät: { geraet } fragt den Stand ab, mit antwort wird abgestimmt,
  // mit geheimnis prüft der Speicher, ob das Gerät dem Moderator gehört.
  async webSocketMessage(ws, text) {
    let nachricht;
    try {
      nachricht = JSON.parse(text);
    } catch {
      return;
    }
    const { geraet, antwort, geheimnis } = nachricht ?? {};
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

    const moderator = geheimnis === undefined ? undefined : await this.istModerator(geheimnis);
    const [eigene] = this.sql.exec("SELECT antwort FROM stimmen WHERE geraet = ?", geraet).toArray();
    ws.send(JSON.stringify({ gesamt: this.gesamt(), eigene: eigene?.antwort ?? null, moderator }));
  }

  async istModerator(geheimnis) {
    return typeof geheimnis === "string"
      && (await pruefwert(geheimnis)) === this.ctx.storage.kv.get("moderator");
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

function zufall(bytes) {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function pruefwert(text) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

function hex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
