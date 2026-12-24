import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

const periods = [7, 14, 30];
const devices = ["phone", "tablet", "desktop"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const pagePath = /^\/(?:[a-z0-9-]+\/[a-z0-9-]+\/)?$/;
const dayMs = 86_400_000;
const moscowDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow", dateStyle: "short" });

function daysEndingOn(now, days) {
  const today = Date.parse(moscowDate.format(now));
  return Array.from({ length: days }, (_, index) =>
    new Date(today - (days - index - 1) * dayMs).toISOString().slice(0, 10));
}

export function openStats(filename) {
  if (filename !== ":memory:") mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS page_views (
      view TEXT PRIMARY KEY NOT NULL,
      visitor TEXT NOT NULL,
      page TEXT NOT NULL,
      device TEXT NOT NULL,
      day TEXT NOT NULL,
      ms INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS page_views_day ON page_views (day);
  `);

  const upsert = db.prepare(`
    INSERT INTO page_views (view, visitor, page, device, day, ms) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (view) DO UPDATE SET ms = excluded.ms
    WHERE visitor = excluded.visitor AND page = excluded.page AND device = excluded.device AND ms < excluded.ms
  `);
  const expire = db.prepare("DELETE FROM page_views WHERE day < ?");
  const counters = "COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS views";
  const total = db.prepare(`SELECT ${counters}, AVG(ms) AS averageMs FROM page_views WHERE day BETWEEN ? AND ?`);
  const activity = db.prepare(`SELECT day, ${counters} FROM page_views WHERE day BETWEEN ? AND ? GROUP BY day`);
  const breakdown = db.prepare("SELECT device, COUNT(*) AS views FROM page_views WHERE day BETWEEN ? AND ? GROUP BY device");
  const pages = db.prepare(`
    SELECT page, COUNT(*) AS views, AVG(ms) AS averageMs FROM page_views WHERE day BETWEEN ? AND ?
    GROUP BY page ORDER BY views DESC, page
  `);

  return {
    record(event, now = new Date()) {
      upsert.run(event.view, event.visitor, event.page, event.device, moscowDate.format(now), event.ms);
    },
    prune(now = new Date()) {
      expire.run(daysEndingOn(now, 30)[0]);
    },
    report(days, now = new Date()) {
      const dates = daysEndingOn(now, days);
      const window = [dates[0], dates.at(-1)];
      const byDay = new Map(activity.all(...window).map(row => [row.day, row]));
      const byDevice = new Map(breakdown.all(...window).map(row => [row.device, row.views]));
      return {
        total: total.get(...window),
        days: dates.map(day => byDay.get(day) ?? { day, visitors: 0, views: 0 }),
        devices: devices.map(device => ({ device, views: byDevice.get(device) ?? 0 })),
        pages: pages.all(...window)
      };
    },
    close() {
      db.close();
    }
  };
}

function isVisit(event) {
  return event && typeof event.visitor === "string" && uuid.test(event.visitor) &&
    typeof event.view === "string" && uuid.test(event.view) &&
    typeof event.page === "string" && event.page.length <= 180 && pagePath.test(event.page) &&
    devices.includes(event.device) && Number.isInteger(event.ms) && event.ms >= 0 && event.ms <= dayMs;
}

function respond(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

export async function serveStats(request, response, url, { origin, stats, resolveFile }) {
  if (request.method === "GET") {
    const period = url.searchParams.get("days") ?? "7";
    if (!periods.some(days => String(days) === period)) return respond(response, 400, { error: "invalid_period" });
    return respond(response, 200, stats.report(Number(period)));
  }

  if (request.method !== "POST") {
    response.setHeader("allow", "GET, POST");
    return respond(response, 405, { error: "method_not_allowed" });
  }
  if (request.headers.origin !== origin) return respond(response, 403, { error: "invalid_origin" });
  if (request.headers["content-type"]?.split(";")[0] !== "application/json") {
    return respond(response, 415, { error: "invalid_content_type" });
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 1024) {
      response.setHeader("connection", "close");
      return respond(response, 413, { error: "body_too_large" });
    }
    chunks.push(chunk);
  }

  let event;
  try {
    event = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return respond(response, 400, { error: "invalid_json" });
  }
  if (!isVisit(event) || !await resolveFile(event.page)) {
    return respond(response, 400, { error: "invalid_visit" });
  }
  stats.record(event);
  return respond(response, 204);
}
