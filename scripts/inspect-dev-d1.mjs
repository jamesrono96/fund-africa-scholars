import process from "node:process";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
const databaseId = "508c3318-27e2-4985-8947-1a84219897a2";
if (!accountId || !token) throw new Error("Missing Cloudflare credentials.");

const response = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      sql: "SELECT name, sql FROM sqlite_master WHERE type IN ('table','index') ORDER BY type, name"
    })
  }
);
const payload = await response.json();
if (!response.ok || payload.success !== true) {
  throw new Error("Unable to inspect the configured D1 schema.");
}
for (const result of payload.result || []) {
  for (const row of result.results || []) {
    console.log(`D1_SCHEMA ${row.name}: ${row.sql}`);
  }
}
