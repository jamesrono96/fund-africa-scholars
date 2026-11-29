import process from "node:process";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
const databaseId = "508c3318-27e2-4985-8947-1a84219897a2";

if (!accountId || !token) {
  throw new Error("Missing Cloudflare credentials.");
}

async function query(sql) {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ sql })
    }
  );
  const payload = await response.json();
  if (!response.ok || payload.success !== true) {
    throw new Error("Unable to verify development D1 migration.");
  }
  return (payload.result || []).flatMap(item => item.results || []);
}

const tables = await query(
  "SELECT name FROM sqlite_master WHERE type='table' AND name='auth_tokens'"
);
if (tables.length !== 1) {
  throw new Error("Migration 0009 verification failed: auth_tokens table is missing.");
}

const columns = await query("PRAGMA table_info(auth_tokens)");
const actual = new Set(columns.map(column => column.name));
const required = ["id", "user_id", "purpose", "token_hash", "expires_at", "consumed_at", "created_at"];
const missing = required.filter(name => !actual.has(name));
if (missing.length) {
  throw new Error(`Migration 0009 verification failed; missing columns: ${missing.join(", ")}`);
}

const indexes = await query(
  "SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_auth_tokens_user_purpose','idx_auth_tokens_expiry')"
);
if (indexes.length !== 2) {
  throw new Error("Migration 0009 verification failed: expected auth-token indexes are missing.");
}

console.log("Verified development D1 auth_tokens table, required columns and indexes.");
