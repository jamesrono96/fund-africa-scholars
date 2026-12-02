// Membership rules for Fund Africa Scholars, exercised against real SQL (SQLite, the
// engine behind Cloudflare D1) built from db/schema.sql rather than mocked responses.
import test from "node:test";
import assert from "node:assert/strict";
import { database, addStudent, addMembership, call, iso } from "./support/real-db.js";
import {
  MEMBERSHIP_PLANS, PAYMENTS_ENABLED, AUTO_RENEWAL_ENABLED, publicPlans, evaluateMembership
} from "../worker/membership.js";

async function membershipOf(sqlite, token) {
  const response = await call(sqlite, token, "/api/student/membership");
  assert.equal(response.status, 200);
  return (await response.json()).membership;
}

test("the plans on offer are Monthly at USD 3 and Annual at USD 20, and nothing else", () => {
  assert.deepEqual(publicPlans().map(plan => [plan.type, plan.amount_minor, plan.currency, plan.term]),
    [["monthly", 300, "USD", "month"], ["annual", 2000, "USD", "year"]]);
  assert.equal(Object.hasOwn(MEMBERSHIP_PLANS, "lifetime"), false);
});

test("a paid monthly plan is active until its expiry date and shows that date", async () => {
  const sqlite = database();
  const token = addStudent(sqlite, "monthly-1");
  const endsAt = iso(20);
  addMembership(sqlite, "monthly-1", { type: "monthly", amount: 300, endsAt });
  const membership = await membershipOf(sqlite, token);
  assert.equal(membership.active, true);
  assert.equal(membership.type, "monthly");
  assert.equal(membership.plan_label, "Monthly Premium");
  assert.equal(membership.expires_at, endsAt);
  assert.equal((await call(sqlite, token, "/api/student/saved")).status, 200);
});

test("a paid annual plan is active until its expiry date and unlocks the same features as monthly", async () => {
  const sqlite = database();
  const token = addStudent(sqlite, "annual-1");
  const endsAt = iso(300);
  addMembership(sqlite, "annual-1", { type: "annual", amount: 2000, endsAt });
  const membership = await membershipOf(sqlite, token);
  assert.equal(membership.active, true);
  assert.equal(membership.type, "annual");
  assert.equal(membership.plan_label, "Annual Premium");
  assert.equal(membership.expires_at, endsAt);
  for (const path of ["/api/student/saved", "/api/student/applications", "/api/student/recommendations"]) {
    assert.equal((await call(sqlite, token, path)).status, 200, path);
  }
});

test("an expired plan loses premium access on the server", async () => {
  for (const [type, amount] of [["monthly", 300], ["annual", 2000]]) {
    const sqlite = database();
    const token = addStudent(sqlite, "expired-" + type);
    addMembership(sqlite, "expired-" + type, { type, amount, startsAt: iso(-40), endsAt: iso(-1) });
    const membership = await membershipOf(sqlite, token);
    assert.equal(membership.active, false, type);
    assert.equal(membership.status, "expired", type);
    for (const path of ["/api/student/saved", "/api/student/applications", "/api/student/recommendations"]) {
      const response = await call(sqlite, token, path);
      assert.equal(response.status, 402, type + " " + path);
      assert.equal((await response.json()).code, "PREMIUM_MEMBERSHIP_REQUIRED");
    }
    // Back on the free tier: public listings only, never the member view.
    const list = await (await call(sqlite, token, "/api/scholarships")).json();
    assert.equal(list.access, "public", type);
  }
});

test("expiry is honoured for database-style timestamps as well as ISO ones", () => {
  const paid = { membership_type: "monthly", status: "active", payment_status: "succeeded", payment_verified_at: "2026-12-01 00:00:00", amount_minor: 300, currency: "USD", starts_at: "2026-12-01 00:00:00", ends_at: "2026-12-31 00:00:00" };
  assert.equal(evaluateMembership(paid, new Date("2026-12-30T23:59:59Z")).active, true);
  assert.equal(evaluateMembership(paid, new Date("2026-12-31T00:00:00Z")).active, false);
  assert.equal(evaluateMembership(paid, new Date("2026-11-30T23:59:59Z")).status, "not_started");
});

test("a monthly or annual plan is never active without an expiry date, a verified payment and the correct price", async () => {
  const cases = [
    ["no-expiry", { type: "monthly", amount: 300, endsAt: null }],
    ["wrong-price-monthly", { type: "monthly", amount: 500, endsAt: iso(20) }],
    ["wrong-price-annual", { type: "annual", amount: 300, endsAt: iso(300) }],
    ["unverified", { type: "annual", amount: 2000, endsAt: iso(300), verifiedAt: null }],
    ["pending", { type: "monthly", amount: 300, endsAt: iso(20), paymentStatus: "pending" }],
    ["revoked", { type: "annual", amount: 2000, endsAt: iso(300), status: "revoked" }],
    ["refunded", { type: "monthly", amount: 300, endsAt: iso(20), status: "refunded" }],
    ["unknown-plan", { type: "weekly", amount: 300, endsAt: iso(5) }]
  ];
  for (const [name, options] of cases) {
    const sqlite = database();
    const token = addStudent(sqlite, name);
    addMembership(sqlite, name, options);
    assert.equal((await membershipOf(sqlite, token)).active, false, name);
    assert.equal((await call(sqlite, token, "/api/student/saved")).status, 402, name);
  }
});

test("an existing verified USD 5 lifetime membership keeps its access and is not converted", async () => {
  const sqlite = database();
  const token = addStudent(sqlite, "legacy-1");
  addMembership(sqlite, "legacy-1", { type: "lifetime", amount: 500, endsAt: null });
  const before = sqlite.prepare("SELECT * FROM memberships WHERE user_id = 'legacy-1'").get();
  const membership = await membershipOf(sqlite, token);
  assert.equal(membership.active, true);
  assert.equal(membership.type, "lifetime");
  assert.equal(membership.legacy, true);
  assert.equal(membership.expires_at, null);
  assert.equal((await call(sqlite, token, "/api/student/saved")).status, 200);
  assert.deepEqual(sqlite.prepare("SELECT * FROM memberships WHERE user_id = 'legacy-1'").get(), before);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM payments").get().n, 1);
});

test("students without a plan can still browse the free directory but not protected details", async () => {
  const sqlite = database();
  const token = addStudent(sqlite, "free-1");
  const membership = await membershipOf(sqlite, token);
  assert.equal(membership.active, false);
  assert.equal(membership.status, "none");
  const list = await call(sqlite, token, "/api/scholarships");
  assert.equal(list.status, 200);
  assert.equal((await list.json()).access, "public");
  assert.equal((await call(sqlite, token, "/api/student/saved")).status, 402);
  assert.equal((await call(sqlite, null, "/api/scholarships")).status, 200);
});

test("payments, renewals and payment webhooks are not active", async () => {
  assert.equal(PAYMENTS_ENABLED, false);
  assert.equal(AUTO_RENEWAL_ENABLED, false);
  const sqlite = database();
  const token = addStudent(sqlite, "nopay-1");
  for (const path of ["/api/payments/checkout", "/api/payments/webhook", "/api/webhooks/payments", "/api/student/membership/subscribe", "/api/student/membership/renew", "/api/membership/checkout"]) {
    const response = await call(sqlite, token, path, "POST");
    assert.ok([403, 404, 405].includes(response.status), path + " returned " + response.status);
  }
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM payments").get().n, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM memberships").get().n, 0);
});
