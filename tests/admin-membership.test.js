// Administrator membership display, exercised through the Worker API against real SQL.
// A membership row that says "active" is not enough: the label must follow the same
// entitlement decision that grants student access.
import test from "node:test";
import assert from "node:assert/strict";
import { database, addStudent, addMembership, call, iso } from "./support/real-db.js";

async function directory(sqlite) {
  const admin = addStudent(sqlite, "admin-1", { role: "admin" });
  const response = await call(sqlite, admin, "/api/admin/users?limit=100");
  assert.equal(response.status, 200);
  const users = (await response.json()).users;
  return id => users.find(user => user.id === id);
}

test("the administrator directory reports entitlement from payment verification, status, refunds and expiry", async () => {
  const sqlite = database();
  const cases = [
    ["monthly-ok", { type: "monthly", amount: 300, endsAt: iso(20) }, true, "active"],
    ["annual-ok", { type: "annual", amount: 2000, endsAt: iso(300) }, true, "active"],
    ["legacy-ok", { type: "lifetime", amount: 500, endsAt: null }, true, "active_legacy"],
    ["expired", { type: "monthly", amount: 300, startsAt: iso(-40), endsAt: iso(-1) }, false, "expired"],
    ["payment-unverified", { type: "annual", amount: 2000, endsAt: iso(300), verifiedAt: null }, false, "unverified"],
    ["payment-pending", { type: "monthly", amount: 300, endsAt: iso(20), paymentStatus: "pending" }, false, "unverified"],
    ["payment-failed", { type: "monthly", amount: 300, endsAt: iso(20), paymentStatus: "failed" }, false, "unverified"],
    ["wrong-amount", { type: "annual", amount: 300, endsAt: iso(300) }, false, "unverified"],
    ["payment-refunded", { type: "annual", amount: 2000, endsAt: iso(300), paymentStatus: "refunded" }, false, "refunded"],
    ["membership-refunded", { type: "monthly", amount: 300, endsAt: iso(20), status: "refunded" }, false, "refunded"],
    ["membership-revoked", { type: "annual", amount: 2000, endsAt: iso(300), status: "revoked" }, false, "revoked"],
    ["no-end-date", { type: "monthly", amount: 300, endsAt: null }, false, "inactive"],
    ["unknown-plan", { type: "weekly", amount: 300, endsAt: iso(5) }, false, "inactive"],
    ["legacy-unverified", { type: "lifetime", amount: 500, endsAt: null, verifiedAt: null }, false, "unverified"]
  ];
  for (const [id, options] of cases) { addStudent(sqlite, id); addMembership(sqlite, id, options); }
  addStudent(sqlite, "no-membership");
  const find = await directory(sqlite);
  for (const [id, , active, state] of cases) {
    const user = find(id);
    // Every one of these rows except the explicitly refunded/revoked ones says "active" in the table.
    assert.equal(user.membership_entitlement.active, active, id);
    assert.equal(user.membership_entitlement.state, state, id);
  }
  assert.equal(find("payment-unverified").membership_status, "active");
  assert.equal(find("payment-refunded").membership_status, "active");
  assert.equal(find("no-membership").membership_entitlement.state, "none");
  assert.equal(find("no-membership").membership_entitlement.active, false);
});

test("the administrator directory agrees with what each student can actually access", async () => {
  const sqlite = database();
  const students = [
    ["s-ok", { type: "monthly", amount: 300, endsAt: iso(20) }],
    ["s-expired", { type: "annual", amount: 2000, startsAt: iso(-400), endsAt: iso(-2) }],
    ["s-refunded", { type: "annual", amount: 2000, endsAt: iso(300), paymentStatus: "refunded" }],
    ["s-unverified", { type: "monthly", amount: 300, endsAt: iso(20), verifiedAt: null }],
    ["s-legacy", { type: "lifetime", amount: 500, endsAt: null }]
  ];
  const tokens = new Map();
  for (const [id, options] of students) { tokens.set(id, addStudent(sqlite, id)); addMembership(sqlite, id, options); }
  const find = await directory(sqlite);
  for (const [id] of students) {
    const premium = (await call(sqlite, tokens.get(id), "/api/student/saved")).status === 200;
    assert.equal(find(id).membership_entitlement.active, premium, id);
  }
});

test("the administrator directory is closed to students and visitors and exposes no payment secrets", async () => {
  const sqlite = database();
  const student = addStudent(sqlite, "student-1");
  addMembership(sqlite, "student-1", { type: "monthly", amount: 300, endsAt: iso(20) });
  assert.equal((await call(sqlite, student, "/api/admin/users")).status, 403);
  assert.equal((await call(sqlite, null, "/api/admin/users")).status, 403);
  const find = await directory(sqlite);
  for (const field of ["password_hash", "token_hash", "provider_payload_redacted", "provider_reference"]) {
    assert.equal(Object.hasOwn(find("student-1"), field), false, field);
  }
  // Reading the directory changes nothing.
  assert.equal(sqlite.prepare("SELECT status FROM memberships WHERE user_id = 'student-1'").get().status, "active");
});
