import process from "node:process";
import { randomUUID, randomBytes } from "node:crypto";

const apiOrigin = "https://fundafricascholars.com";
const apiBase = "https://api.fundafricascholars.com";
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
const databaseId = "508c3318-27e2-4985-8947-1a84219897a2";
const email = `fas-smoke-${randomUUID()}@example.invalid`;
const password = `T9!${randomBytes(24).toString("base64url")}x`;

if (!accountId || !token) throw new Error("Cloudflare D1 cleanup credentials are missing.");

async function request(path, options = {}) {
  return fetch(apiBase + path, {
    ...options,
    headers: { Origin: apiOrigin, ...(options.headers || {}) }
  });
}

async function cleanup() {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ sql: "DELETE FROM users WHERE email = ?", params: [email] })
    }
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    throw new Error("Could not clean up the temporary authentication smoke-test account.");
  }
}

let failure;
try {
  const registration = await request("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      full_name: "FAS Automated Smoke Test",
      email,
      country_of_residence: "Kenya",
      phone_number: "+254700000001",
      password
    })
  });
  const registrationBody = await registration.json().catch(() => ({}));
  if (registration.status !== 201) {
    throw new Error(`Registration smoke test failed: HTTP ${registration.status}; ${registrationBody.error || "No error detail returned"}`);
  }
  console.log("Registration endpoint: PASS (HTTP 201).");

  const setCookie = registration.headers.get("set-cookie") || "";
  const sessionCookie = setCookie.split(";")[0];
  if (!sessionCookie.startsWith("fas_session=")) throw new Error("Registration did not issue the expected session cookie.");

  const me = await request("/api/auth/me", { headers: { Cookie: sessionCookie } });
  if (me.status !== 200) throw new Error(`New session check failed: HTTP ${me.status}.`);
  console.log("New session check: PASS.");

  const login = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  if (login.status !== 200) throw new Error(`Login smoke test failed: HTTP ${login.status}.`);
  console.log("Login endpoint: PASS.");

  const loginCookie = (login.headers.get("set-cookie") || "").split(";")[0];
  const logout = await request("/api/auth/logout", {
    method: "POST",
    headers: { Cookie: loginCookie }
  });
  if (logout.status !== 200) throw new Error(`Logout smoke test failed: HTTP ${logout.status}.`);
  console.log("Logout endpoint: PASS.");
} catch (error) {
  failure = error;
} finally {
  try {
    await cleanup();
    console.log("Temporary smoke-test account cleanup: PASS.");
  } catch (error) {
    console.error(error.message);
    failure ||= error;
  }
}
if (failure) throw failure;
console.log("Live development authentication smoke test passed.");
