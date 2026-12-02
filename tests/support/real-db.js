// Shared helpers for tests that run the Worker against real SQL (SQLite, the engine behind
// Cloudflare D1), built from db/schema.sql and the numbered migrations. Nothing here is mocked.
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import worker from "../../worker/index.js";

// Same build as the repository's schema validation: base schema, then every numbered
// migration except the manual admin-setup template.
const MIGRATIONS_DIR = new URL("../../db/migrations/", import.meta.url);
const SCHEMA = [readFileSync(new URL("../../db/schema.sql", import.meta.url), "utf8"),
  ...readdirSync(MIGRATIONS_DIR).filter(name => name.endsWith(".sql") && name !== "0003_admin_setup_template.sql").sort()
    .map(name => readFileSync(new URL(name, MIGRATIONS_DIR), "utf8"))].join("\n");
export const ORIGIN = "https://app.example.test";
export const DAY = 86400000;
export const iso = offsetDays => new Date(Date.now() + offsetDays * DAY).toISOString();

// Minimal D1-compatible wrapper around node:sqlite.
export function d1(sqlite) {
  return {
    prepare(sql) {
      let values = [];
      const statement = {
        bind: (...bound) => { values = bound; return statement; },
        first: async () => sqlite.prepare(sql).get(...values) ?? null,
        all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
        run: async () => { const info = sqlite.prepare(sql).run(...values); return { meta: { changes: Number(info.changes) } }; }
      };
      return statement;
    }
  };
}

export function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(SCHEMA);
  return sqlite;
}

export function addStudent(sqlite, id, { role = "student", verified = true } = {}) {
  sqlite.prepare("INSERT INTO users (id, email, password_hash, full_name, role, email_verified_at) VALUES (?, ?, 'not-a-real-hash', ?, ?, ?)")
    .run(id, id + "@example.test", "Student " + id, role, verified ? iso(-10) : null);
  const token = "session-token-" + id;
  sqlite.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)")
    .run("session-" + id, id, createHash("sha256").update(token).digest("hex"), iso(1));
  return token;
}

export function addMembership(sqlite, userId, { type, amount, startsAt = iso(-1), endsAt = null, status = "active", paymentStatus = "succeeded", verifiedAt = iso(-1) }) {
  sqlite.prepare("INSERT INTO payments (id, user_id, provider, amount_minor, currency, status, verified_at) VALUES (?, ?, 'manual-test', ?, 'USD', ?, ?)")
    .run("payment-" + userId, userId, amount, paymentStatus, verifiedAt);
  sqlite.prepare("INSERT INTO memberships (id, user_id, payment_id, membership_type, status, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run("membership-" + userId, userId, "payment-" + userId, type, status, startsAt, endsAt);
}

export function call(sqlite, token, path, method = "GET") {
  const headers = { origin: ORIGIN };
  if (token) headers.cookie = "fas_session=" + token;
  return worker.fetch(new Request(ORIGIN + path, { method, headers }), { DB: d1(sqlite), APP_ORIGIN: ORIGIN });
}

