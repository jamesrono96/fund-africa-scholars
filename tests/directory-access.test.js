// Free directory and Premium detail access, exercised through the Worker API against
// real SQL (SQLite built from db/schema.sql and the migrations). No mocked responses.
import test from "node:test";
import assert from "node:assert/strict";
import { database, addStudent, addMembership, call, iso } from "./support/real-db.js";
import { PUBLIC_SCHOLARSHIP_FIELDS, PROTECTED_SCHOLARSHIP_FIELDS } from "../worker/scholarship-fields.js";

const SECRET_PROVIDER = "Zephyrfield University";
const SECRET_URL = "https://apply.zephyrfield.example/scholarships/award";
const SECRET_FUNDING = "Tuition, flights and a 1,450 monthly stipend";
const day = offset => iso(offset).slice(0, 10);

function addScholarship(sqlite, id, overrides = {}) {
  const row = {
    title: SECRET_PROVIDER + " Global Leaders Award " + id, public_title: "Global Leaders Scholarship in Public Health", provider: SECRET_PROVIDER, destination_country: "Canada",
    study_levels: '["Masters"]', subject_areas: '["Public Health"]', funding_type: "fully_funded",
    funding_details: SECRET_FUNDING, eligibility_summary: "Open to citizens of African countries.",
    application_deadline: day(60), official_url: SECRET_URL, source_checked_at: "2026-11-28",
    verification_status: "verified", publication_status: "published", ...overrides
  };
  sqlite.prepare(`INSERT INTO scholarships (id, title, public_title, provider, destination_country, study_levels, subject_areas,
    funding_type, funding_details, eligibility_summary, application_deadline, official_url, source_checked_at,
    verification_status, publication_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` )
    .run(id, row.title, row.public_title, row.provider, row.destination_country, row.study_levels, row.subject_areas, row.funding_type,
      row.funding_details, row.eligibility_summary, row.application_deadline, row.official_url, row.source_checked_at,
      row.verification_status, row.publication_status);
}

function seeded() {
  const sqlite = database();
  addScholarship(sqlite, "open-verified");
  addScholarship(sqlite, "closed-verified", { application_deadline: day(-5), destination_country: "Germany" });
  addScholarship(sqlite, "published-unverified", { verification_status: "pending" });
  addScholarship(sqlite, "draft-verified", { publication_status: "draft" });
  addScholarship(sqlite, "archived-verified", { publication_status: "archived" });
  return sqlite;
}

function assertNoProtectedData(text, label) {
  for (const secret of [SECRET_PROVIDER, "zephyrfield", SECRET_FUNDING, "1,450"]) {
    assert.equal(text.toLowerCase().includes(secret.toLowerCase()), false, label + " leaked " + secret);
  }
}

// Every audience that is not an entitled Premium student.
function freeAudiences(sqlite) {
  const audiences = [["anonymous visitor", null], ["free student", addStudent(sqlite, "free")]];
  audiences.push(["unverified-email student", addStudent(sqlite, "unverified", { verified: false })]);
  const expired = addStudent(sqlite, "expired");
  addMembership(sqlite, "expired", { type: "monthly", amount: 300, startsAt: iso(-40), endsAt: iso(-1) });
  audiences.push(["expired monthly student", expired]);
  const refunded = addStudent(sqlite, "refunded");
  addMembership(sqlite, "refunded", { type: "annual", amount: 2000, endsAt: iso(300), paymentStatus: "refunded" });
  audiences.push(["refunded annual student", refunded]);
  const unpaid = addStudent(sqlite, "unpaid");
  addMembership(sqlite, "unpaid", { type: "annual", amount: 2000, endsAt: iso(300), verifiedAt: null });
  audiences.push(["active-row-but-unverified-payment student", unpaid]);
  return audiences;
}

test("free audiences can list individual published, verified scholarships with public-safe fields only", async () => {
  const sqlite = seeded();
  for (const [label, token] of freeAudiences(sqlite)) {
    const response = await call(sqlite, token, "/api/scholarships");
    assert.equal(response.status, 200, label);
    const text = await response.text();
    assertNoProtectedData(text, label);
    const data = JSON.parse(text);
    assert.equal(data.access, "public", label);
    assert.deepEqual(data.scholarships.map(item => item.id).sort(), ["closed-verified", "open-verified"], label);
    for (const item of data.scholarships) {
      assert.deepEqual(Object.keys(item).sort(), [...PUBLIC_SCHOLARSHIP_FIELDS, "availability", "verification_status"].sort(), label);
      for (const field of PROTECTED_SCHOLARSHIP_FIELDS) assert.equal(Object.hasOwn(item, field), false, label + " " + field);
    }
    const open = data.scholarships.find(item => item.id === "open-verified");
    assert.equal(open.title, "Global Leaders Scholarship in Public Health");
    assert.equal(open.destination_country, "Canada");
    assert.equal(open.eligibility_summary, "Open to citizens of African countries.");
    assert.equal(open.availability, "open");
    assert.equal(data.scholarships.find(item => item.id === "closed-verified").availability, "closed");
    assert.deepEqual(data.plans.map(plan => [plan.type, plan.amount_minor]), [["monthly", 300], ["annual", 2000]]);
    assert.equal(data.payments_enabled, false);
  }
});

test("free audiences can open one verified listing and never receive protected details", async () => {
  const sqlite = seeded();
  for (const [label, token] of freeAudiences(sqlite)) {
    const response = await call(sqlite, token, "/api/scholarships/open-verified");
    assert.equal(response.status, 200, label);
    const text = await response.text();
    assertNoProtectedData(text, label);
    const data = JSON.parse(text);
    assert.equal(data.access, "public", label);
    assert.equal(data.scholarship.title, "Global Leaders Scholarship in Public Health", label);
    for (const field of PROTECTED_SCHOLARSHIP_FIELDS) assert.equal(Object.hasOwn(data.scholarship, field), false, label + " " + field);
    assert.deepEqual(data.locked_fields, [...PROTECTED_SCHOLARSHIP_FIELDS], label);
  }
});

test("unverified, draft and archived scholarships are not visible to free audiences", async () => {
  const sqlite = seeded();
  const token = addStudent(sqlite, "free-2");
  for (const id of ["published-unverified", "draft-verified", "archived-verified", "does-not-exist"]) {
    assert.equal((await call(sqlite, null, "/api/scholarships/" + id)).status, 404, id);
    assert.equal((await call(sqlite, token, "/api/scholarships/" + id)).status, 404, id);
  }
});

test("free search and filters work on public fields and cannot be used to guess the provider", async () => {
  const sqlite = seeded();
  const ids = async query => (await (await call(sqlite, null, "/api/scholarships?" + query)).json()).scholarships.map(item => item.id).sort();
  assert.deepEqual(await ids("country=Germany"), ["closed-verified"]);
  assert.deepEqual(await ids("deadline=upcoming"), ["open-verified"]);
  assert.deepEqual(await ids("deadline=expired"), ["closed-verified"]);
  assert.deepEqual(await ids("level=Masters&funding=fully_funded&subject=Health"), ["closed-verified", "open-verified"]);
  assert.deepEqual(await ids("q=Leaders"), ["closed-verified", "open-verified"]);
  assert.deepEqual(await ids("q=Zephyrfield"), []);
  assert.deepEqual(await ids("level=PhD"), []);
});

test("free listings are paginated", async () => {
  const sqlite = database();
  for (let n = 1; n <= 5; n += 1) addScholarship(sqlite, "item-" + n, { application_deadline: day(10 + n) });
  const first = await (await call(sqlite, null, "/api/scholarships?limit=2")).json();
  assert.deepEqual(first.scholarships.map(item => item.id), ["item-1", "item-2"]);
  assert.equal(first.has_more, true);
  const last = await (await call(sqlite, null, "/api/scholarships?limit=2&offset=4")).json();
  assert.deepEqual(last.scholarships.map(item => item.id), ["item-5"]);
  assert.equal(last.has_more, false);
});

test("active monthly, annual and legacy lifetime members receive protected details and the application link", async () => {
  const plans = [["monthly", 300, iso(20)], ["annual", 2000, iso(300)], ["lifetime", 500, null]];
  for (const [type, amount, endsAt] of plans) {
    const sqlite = seeded();
    const token = addStudent(sqlite, "member-" + type);
    addMembership(sqlite, "member-" + type, { type, amount, endsAt });
    const detail = await (await call(sqlite, token, "/api/scholarships/open-verified")).json();
    assert.equal(detail.access, "member", type);
    assert.equal(detail.scholarship.provider, SECRET_PROVIDER, type);
    assert.equal(detail.scholarship.official_url, SECRET_URL, type);
    assert.equal(detail.scholarship.funding_details, SECRET_FUNDING, type);
    const list = await (await call(sqlite, token, "/api/scholarships")).json();
    assert.equal(list.access, "member", type);
    assert.equal(list.scholarships.find(item => item.id === "open-verified").official_url, SECRET_URL, type);
  }
});

test("premium tools stay locked for free students who can browse listings", async () => {
  const sqlite = seeded();
  const token = addStudent(sqlite, "free-3");
  assert.equal((await call(sqlite, token, "/api/scholarships/open-verified")).status, 200);
  for (const path of ["/api/student/saved", "/api/student/applications", "/api/student/recommendations"]) {
    const response = await call(sqlite, token, path);
    assert.equal(response.status, 402, path);
    assert.equal((await response.json()).code, "PREMIUM_MEMBERSHIP_REQUIRED");
  }
});

test("browsing the directory does not write to scholarships, payments or memberships", async () => {
  const sqlite = seeded();
  const before = JSON.stringify(sqlite.prepare("SELECT * FROM scholarships ORDER BY id").all());
  await call(sqlite, null, "/api/scholarships");
  await call(sqlite, null, "/api/scholarships/open-verified");
  assert.equal(JSON.stringify(sqlite.prepare("SELECT * FROM scholarships ORDER BY id").all()), before);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM payments").get().n, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM memberships").get().n, 0);
});
