// Review, verification and publishing of discovered scholarships, run against real SQL
// (SQLite built from db/schema.sql and the migrations, including the seeded review queue).
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { ORIGIN, addStudent, call, d1, database, iso } from "./support/real-db.js";

const SEEDED = "fas-cand-stirling-africa-2027";
const PAGE_TEXT = "The Undergraduate Africa Scholarship offers eligible students £5,000 per year towards annual fees. " +
  "Applicants must be living in Africa at the time of application. The application deadline is 31 January 2027. " +
  "This award is open to undergraduate applicants. No separate application is required.";
const PAGE = "<html><head><title>Africa Scholarship</title></head><body><p>" + PAGE_TEXT + "</p></body></html>";
const CONFIRMATION = {
  checked_official_page: true, destination_country: "United Kingdom", study_levels: ["Undergraduate"],
  funding_type: "tuition_only", funding_details: "£5,000 per year towards annual fees.",
  eligibility_summary: "Undergraduate applicants living in Africa at the time of application.", application_deadline: iso(60).slice(0, 10)
};

function admin(sqlite, { verified = true } = {}) { return addStudent(sqlite, "admin-" + (verified ? "ok" : "unverified"), { role: "admin", verified }); }
function send(sqlite, token, path, method, body, extraEnv = {}) {
  const headers = { origin: ORIGIN, "content-type": "application/json" };
  if (token) headers.cookie = "fas_session=" + token;
  return worker.fetch(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    { DB: d1(sqlite), APP_ORIGIN: ORIGIN, ...extraEnv });
}
async function withOfficialPage(run) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(PAGE, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  try { return await run(); } finally { globalThis.fetch = original; }
}
const scholarshipFor = (sqlite, candidateId) => sqlite.prepare("SELECT sh.* FROM scholarship_candidates c JOIN scholarships sh ON sh.id=c.scholarship_id WHERE c.id=?").get(candidateId);

test("the seeded review queue is listed and each waiting scholarship can be opened individually", async () => {
  const sqlite = database(), token = admin(sqlite);
  const list = await (await call(sqlite, token, "/api/admin/discovery/candidates")).json();
  assert.equal(list.candidates.length, 6);
  for (const candidate of list.candidates) {
    const history = await call(sqlite, token, "/api/admin/discovery/candidates/" + candidate.id + "/history");
    assert.equal(history.status, 200, candidate.id);
  }
});

test("an administrator without a verified email cannot use the review tools", async () => {
  const sqlite = database(), token = admin(sqlite, { verified: false });
  assert.equal((await call(sqlite, token, "/api/admin/discovery/candidates")).status, 403);
  assert.equal((await send(sqlite, token, "/api/admin/discovery/candidates/" + SEEDED, "PATCH", { review_status: "accepted", confirmation: CONFIRMATION })).status, 403);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarships").get().n, 0);
});

async function acceptVerifyAndPublish(sqlite, token, candidateId = SEEDED) {
  const candidate = sqlite.prepare("SELECT * FROM scholarship_candidates WHERE id=?").get(candidateId);
  const accepted = await send(sqlite, token, "/api/admin/discovery/candidates/" + candidateId, "PATCH", {
    review_status: "accepted", review_notes: "Administrator checked the official source."
  });
  assert.equal(accepted.status, 200);
  assert.match((await accepted.json()).message, /not been verified or published/i);

  const created = await send(sqlite, token, "/api/admin/discovery/candidates/" + candidateId + "/create-draft", "POST", {});
  assert.equal(created.status, 201);
  const draft = await created.json();
  const details = await send(sqlite, token, "/api/admin/scholarships/" + draft.id, "PATCH", {
    public_title: "Undergraduate Africa Scholarship",
    destination_country: "United Kingdom",
    study_levels: ["Undergraduate"],
    funding_type: "tuition_only",
    funding_details: "£5,000 per year towards annual fees.",
    eligibility_summary: "Undergraduate applicants living in Africa at the time of application.",
    application_deadline: CONFIRMATION.application_deadline
  });
  assert.equal(details.status, 200);

  const checks = [
    ["official_source", "The official provider page identifies this scholarship."],
    ["current_intake", "The current application intake and award details are shown."],
    ["eligible_nationalities", "Applicants must be living in Africa at the time of application."],
    ["study_level", "This award is open to undergraduate applicants."],
    ["funding_terms", "The award offers eligible students £5,000 per year towards annual fees."],
    ["application_deadline", "The application deadline is 31 January 2027."],
    ["application_route", "No separate application is required."]
  ];
  for (const [check_key, evidence_excerpt] of checks) {
    const result = await send(sqlite, token, "/api/admin/scholarships/" + draft.id + "/verification-checklist", "POST", {
      check_key, decision: "confirmed", evidence_url: candidate.official_url, evidence_excerpt
    });
    assert.equal(result.status, 201, check_key);
  }

  const verified = await send(sqlite, token, "/api/admin/discovery/candidates/" + candidateId + "/verify", "POST", {});
  assert.equal(verified.status, 200);
  const verification = await verified.json();
  assert.equal(verification.verification_status, "verified");
  assert.equal(verification.publication_status, "draft");
  const afterVerification = scholarshipFor(sqlite, candidateId);
  assert.equal(afterVerification.verification_status, "verified");
  assert.equal(afterVerification.publication_status, "draft");

  const published = await send(sqlite, token, "/api/admin/scholarships/" + draft.id, "PATCH", {
    publication_status: "published"
  });
  assert.equal(published.status, 200);
  return { candidate, draft, row: scholarshipFor(sqlite, candidateId) };
}

test("accepting a candidate records review status but never verifies or publishes it", async () => {
  const sqlite = database(), token = admin(sqlite);
  const response = await send(sqlite, token, "/api/admin/discovery/candidates/" + SEEDED, "PATCH", {
    review_status: "accepted"
  });
  assert.equal(response.status, 200);
  assert.match((await response.json()).message, /not been verified or published/i);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarships").get().n, 0);
  assert.equal(sqlite.prepare("SELECT review_status FROM scholarship_candidates WHERE id=?").get(SEEDED).review_status, "accepted");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='discovery.candidate_accepted'").get().n, 1);
});

test("a verified draft must be explicitly published as a separate action", async () => {
  const sqlite = database(), token = admin(sqlite);
  const { row } = await acceptVerifyAndPublish(sqlite, token);
  assert.equal(row.verification_status, "verified");
  assert.equal(row.publication_status, "published");
  assert.equal(row.funding_type, "tuition_only");
  assert.deepEqual(JSON.parse(row.study_levels), ["Undergraduate"]);
  const directory = await (await call(sqlite, null, "/api/scholarships")).json();
  assert.equal(directory.scholarships.length, 1);
  assert.equal(directory.scholarships[0].title, "Undergraduate Africa Scholarship");
  assert.equal(JSON.stringify(directory).includes("stir.ac.uk"), false);
  assert.equal(JSON.stringify(directory).includes("University of Stirling"), false);
  const acceptedLog = sqlite.prepare("SELECT details_json FROM audit_logs WHERE action='discovery.candidate_accepted'").get();
  assert.equal(JSON.parse(acceptedLog.details_json).explicit_admin_action, true);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='discovery.candidate_verified'").get().n, 1);
});

test("rejecting a published opportunity withdraws it from students and keeps the record", async () => {
  const sqlite = database(), token = admin(sqlite);
  await acceptVerifyAndPublish(sqlite, token);
  const response = await send(sqlite, token, "/api/admin/discovery/candidates/" + SEEDED, "PATCH", { review_status: "rejected" });
  assert.equal(response.status, 200);
  assert.equal(scholarshipFor(sqlite, SEEDED).publication_status, "draft");
  assert.equal((await (await call(sqlite, null, "/api/scholarships")).json()).scholarships.length, 0);
});

test("rejecting a waiting opportunity never creates a scholarship", async () => {
  const sqlite = database(), token = admin(sqlite);
  assert.equal((await send(sqlite, token, "/api/admin/discovery/candidates/" + SEEDED, "PATCH", { review_status: "rejected" })).status, 200);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarships").get().n, 0);
});

test("the queue flags passed deadlines and possible duplicates", async () => {
  const sqlite = database(), token = admin(sqlite);
  sqlite.prepare("UPDATE scholarship_candidates SET application_deadline=? WHERE id='fas-cand-leeds-intl-2027'").run(iso(-5).slice(0, 10));
  const { row: published } = await acceptVerifyAndPublish(sqlite, token);
  sqlite.prepare("INSERT INTO scholarship_candidates (id,title,provider,official_url,normalized_url,content_fingerprint,review_status) VALUES ('copy-1',?,?,?,?,?,'pending')")
    .run(published.title, published.provider, "https://www.stir.ac.uk/copy", "https://www.stir.ac.uk/copy", "copy-fingerprint");
  const byId = Object.fromEntries((await (await call(sqlite, token, "/api/admin/discovery/candidates")).json()).candidates.map(c => [c.id, c]));
  assert.equal(byId["fas-cand-leeds-intl-2027"].deadline_passed, true);
  assert.equal(byId["fas-cand-essex-intl-2027"].deadline_passed, false);
  assert.match(byId["copy-1"].possible_duplicate_of, /Published scholarship/);
  assert.equal(byId[SEEDED].possible_duplicate_of, null);
});

test("the AI summary is saved for valid model output, keeps only quotes found on the page and publishes nothing", async () => {
  const sqlite = database(), token = admin(sqlite);
  const AI = { run: async () => ({ response: JSON.stringify({
    summary: "Tuition reduction for students living in Africa.",
    funding: [{ value: "£5,000 per year", evidence: "offers eligible students £5,000 per year towards annual fees", confidence: "high" }],
    study_levels: [{ value: "Undergraduate", evidence: "This award is open to undergraduate applicants", confidence: "high" }],
    eligibility: [{ value: "Living in Africa", evidence: "Applicants must be living in Africa at the time of application", confidence: "medium" }],
    deadlines: [{ value: "31 January 2027", evidence: "The application deadline is 31 January 2027", confidence: "high" },
                { value: "1 March 2030", evidence: "This sentence is not on the official page at all", confidence: "high" }],
    application_route: [{ value: "Automatic", evidence: "No separate application is required", confidence: "medium" }]
  }) }) };
  const response = await withOfficialPage(() => send(sqlite, token, "/api/admin/discovery/candidates/" + SEEDED + "/ai-extract", "POST", {}, { AI }));
  assert.equal(response.status, 200);
  const saved = JSON.parse(sqlite.prepare("SELECT extracted_data_json FROM scholarship_candidates WHERE id=?").get(SEEDED).extracted_data_json);
  const report = saved.ai_review.verification_report;
  assert.equal(saved.ai_review.deadlines.length, 1);
  assert.equal(report.checks.length, 8);
  assert.deepEqual(report.missing_items, ["Eligible nationalities", "Required documents", "Current application status"]);
  assert.ok(saved.structured_suggestions, "the earlier researched suggestions are kept");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarships").get().n, 0);
});

test("the rule-based page check saves its findings and keeps earlier ones", async () => {
  const sqlite = database(), token = admin(sqlite);
  const response = await withOfficialPage(() => send(sqlite, token, "/api/admin/discovery/candidates/" + SEEDED + "/extract", "POST", {}));
  assert.equal(response.status, 200);
  const row = sqlite.prepare("SELECT extracted_data_json,review_status FROM scholarship_candidates WHERE id=?").get(SEEDED);
  const saved = JSON.parse(row.extracted_data_json);
  assert.equal(saved.extraction_method, "rule_based_evidence_assisted_review");
  assert.equal(saved.discovery_method, "official_page_research_seed");
  assert.equal(row.review_status, "pending");
});

test("a search checks registered sources, queues new links privately and limits AI checks", async () => {
  const sqlite = database(), token = admin(sqlite);
  const links = Array.from({ length: 40 }, (_, i) => `<a href="/scholarships/award-${i}">Africa Scholarship ${i}</a>`).join("");
  const original = globalThis.fetch;
  globalThis.fetch = async url => new Response(`<html><body>${links}<p>${PAGE_TEXT}</p></body></html>`, { status: 200, headers: { "content-type": "text/html" } });
  let aiCalls = 0;
  const AI = { run: async () => { aiCalls++; return { response: JSON.stringify({ summary: "x" }) }; } };
  const before = sqlite.prepare("SELECT COUNT(*) AS n FROM scholarship_candidates").get().n;
  let response;
  try { response = await send(sqlite, token, "/api/admin/discovery/search", "POST", {}, { AI }); } finally { globalThis.fetch = original; }
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(body.checked >= 1 && body.checked <= 10);
  for (const result of body.results) assert.ok((result.candidates_found || 0) <= 15);
  assert.ok(aiCalls <= 6, "AI checks per search are capped, got " + aiCalls);
  assert.ok(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarship_candidates").get().n > before);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarship_candidates WHERE review_status<>'pending'").get().n, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarships").get().n, 0);
});
