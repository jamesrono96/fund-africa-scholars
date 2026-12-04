import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { runScheduledDiscovery } from "../worker/discovery.js";
import { cleanupExpiredSessions } from "../worker/index.js";

class MockD1 {
  statements = [];
  prepare(sql) {
    const statement = { sql, values: [] };
    this.statements.push(statement);
    const prepared = {
      bind: (...values) => { statement.values = values; return prepared; },
      first: async () => null,
      all: async () => ({ results: [] }),
      run: async () => ({ meta: { changes: 0 } })
    };
    return prepared;
  }
}

function request(path, options = {}) {
  return new Request("https://app.example.test" + path, options);
}

test("health endpoint reports service status without exposing configuration", async () => {
  const response = await worker.fetch(request("/api/health"), {
    DB: new MockD1(), APP_ENV: "test"
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: "ok", service: "fund-africa-scholars-api", environment: "test"
  });
});

test("API returns a clear unavailable response when D1 is not configured", async () => {
  const response = await worker.fetch(request("/api/health"), {});
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /Database is not configured/);
});


test("CORS allows only the configured custom-domain site origins", async () => {
  const env = {
    DB: new MockD1(),
    APP_ORIGINS: "https://fundafricascholars.com,https://www.fundafricascholars.com,https://jamesrono96.github.io"
  };
  const allowed = await worker.fetch(new Request("https://api.fundafricascholars.com/api/health", {
    headers: { origin: "https://fundafricascholars.com" }
  }), env);
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get("access-control-allow-origin"), "https://fundafricascholars.com");
  assert.equal(allowed.headers.get("access-control-allow-credentials"), "true");

  const blocked = await worker.fetch(new Request("https://api.fundafricascholars.com/api/health", {
    headers: { origin: "https://attacker.example" }
  }), env);
  assert.equal(blocked.status, 200);
  assert.equal(blocked.headers.get("access-control-allow-origin"), null);
});

test("registration requires a supported country and matching international phone prefix", async () => {
  const db = new MockD1();
  const base = {
    email: "student@example.com",
    password: "long-secure-password",
    full_name: "Student Name"
  };
  const missingCountry = await worker.fetch(request("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://app.example.test" },
    body: JSON.stringify({ ...base, phone_number: "+254712345678" })
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(missingCountry.status, 400);
  assert.match((await missingCountry.json()).error, /select a valid country/i);

  const wrongDialCode = await worker.fetch(request("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://app.example.test" },
    body: JSON.stringify({ ...base, country_of_residence: "Kenya", phone_number: "+252612345678" })
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(wrongDialCode.status, 400);
  assert.match((await wrongDialCode.json()).error, /calling code/i);
  assert.equal(db.statements.length, 0);
});

test("registration rejects an untrusted origin before database access", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://attacker.example" },
    body: JSON.stringify({ email: "student@example.com", password: "long-secure-password", full_name: "Student Name" })
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 403);
  assert.equal(db.statements.length, 0);
});

test("registration enforces the streaming JSON body limit even without Content-Length", async () => {
  const db = new MockD1();
  const oversized = JSON.stringify({
    email: "student@example.com",
    password: "long-secure-password",
    full_name: "Student Name",
    extra: "x".repeat(9000)
  });
  const response = await worker.fetch(request("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://app.example.test" },
    body: oversized
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /too large/);
  assert.equal(db.statements.length, 0);
});

test("logout rejects requests from an untrusted origin without revoking a session", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/auth/logout", {
    method: "POST",
    headers: {
      origin: "https://attacker.example",
      cookie: "fas_session=valid-test-session"
    }
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 403);
  assert.equal(db.statements.length, 0);
});

test("logout revokes the current session for the configured application origin", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/auth/logout", {
    method: "POST",
    headers: {
      origin: "https://app.example.test",
      cookie: "fas_session=valid-test-session"
    }
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.ok(db.statements.some(item => item.sql.includes("DELETE FROM sessions WHERE token_hash = ?")));
  assert.match(response.headers.get("set-cookie"), /HttpOnly/);
  assert.match(response.headers.get("set-cookie"), /Max-Age=0/);
});

test("unverified student accounts cannot access student features", async () => {
  class UnverifiedStudentDB extends StudentMockD1 {
    prepare(sql) {
      const prepared = super.prepare(sql);
      if (!sql.includes("FROM sessions") && sql.includes("JOIN users")) return prepared;
      return {
        bind: (...values) => { prepared.bind(...values); return {
          first: async () => ({ id: "student-1", email: "student@example.test", full_name: "Test Student", email_verified_at: null }),
          all: prepared.all,
          run: prepared.run
        }; }
      };
    }
  }
  const response = await worker.fetch(studentRequest("/api/student/profile", "GET"), {
    DB: new UnverifiedStudentDB(), APP_ORIGIN: "https://app.example.test"
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "EMAIL_VERIFICATION_REQUIRED");
});

test("student endpoints require an authenticated session", async () => {
  const response = await worker.fetch(request("/api/student/saved"), { DB: new MockD1() });
  assert.equal(response.status, 401);
});

test("admin scholarship endpoints reject unauthenticated requests", async () => {
  const response = await worker.fetch(request("/api/admin/scholarships"), { DB: new MockD1() });
  assert.equal(response.status, 403);
});

test("discovery endpoints reject unauthenticated requests", async () => {
  const response = await worker.fetch(request("/api/admin/discovery/sources"), { DB: new MockD1() });
  assert.equal(response.status, 403);
});

test("admin can deactivate an official discovery source", async () => {
  class SourceAdminDB extends MockD1 {
    prepare(sql) {
      const statement = { sql, values: [] }; this.statements.push(statement);
      const prepared = {
        bind: (...values) => { statement.values = values; return prepared; },
        first: async () => {
          if (sql.includes("FROM sessions JOIN users")) return { id: "admin-1", role: "admin", email_verified_at: "2026-11-29T00:00:00.000Z" };
          if (sql.includes("SELECT id FROM scholarship_sources")) return { id: "123e4567-e89b-12d3-a456-426614174000" };
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 1 } })
      };
      return prepared;
    }
  }
  const db = new SourceAdminDB();
  const response = await worker.fetch(request("/api/admin/discovery/sources/123e4567-e89b-12d3-a456-426614174000", {
    method: "PATCH",
    headers: { "content-type": "application/json", origin: "https://app.example.test", cookie: "fas_session=admin-token" },
    body: JSON.stringify({ is_active: false })
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 200);
  assert.match(db.statements.find(x => x.sql.startsWith("UPDATE scholarship_sources")).sql, /is_active=\?/);
  assert.equal(db.statements.find(x => x.sql.startsWith("UPDATE scholarship_sources")).values[0], 0);
});

test("source updates reject unsupported fields and invalid check intervals", async () => {
  class SourceAdminDB extends MockD1 {
    prepare(sql) {
      const prepared = {
        bind: (...values) => { this.statements.push({sql,values}); return prepared; },
        first: async () => sql.includes("FROM sessions JOIN users") ? { id: "admin-1", role: "admin", email_verified_at: "2026-11-29T00:00:00.000Z" } : { id: "source-1" },
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 1 } })
      };
      return prepared;
    }
  }
  for (const body of [{ is_active: "false" }, { check_frequency_days: 0 }, { source_url: "https://attacker.example" }]) {
    const response = await worker.fetch(request("/api/admin/discovery/sources/123e4567-e89b-12d3-a456-426614174000", {
      method: "PATCH",
      headers: { "content-type": "application/json", origin: "https://app.example.test", cookie: "fas_session=admin-token" },
      body: JSON.stringify(body)
    }), { DB: new SourceAdminDB(), APP_ORIGIN: "https://app.example.test" });
    assert.equal(response.status, 400);
  }
});

test("free public scholarship search lists verified opportunities with public-safe columns only", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/scholarships?limit=10&q=oxford"), { DB: db });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.access, "public");
  assert.deepEqual(data.scholarships, []);
  assert.equal(data.payments_enabled, false);
  const sql = db.statements.at(-1).sql;
  assert.match(sql, /publication_status = 'published' AND verification_status = 'verified'/);
  for (const column of ["provider", "official_url", "funding_details", "source_checked_at"]) assert.equal(sql.includes(column), false, column);
});

test("free users get a public listing query that never selects the provider or application link", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/scholarships/example-id"), { DB: db });
  assert.equal(response.status, 404);
  const sql = db.statements.at(-1).sql;
  assert.match(sql, /verification_status = 'verified'/);
  for (const column of ["provider", "official_url", "funding_details"]) assert.equal(sql.includes(column), false, column);
});

test("active Premium members can retrieve full scholarship details", async () => {
  class MemberDB extends MockD1 {
    prepare(sql) {
      const prepared = {
        bind: (...values) => { this.statements.push({ sql, values }); return prepared; },
        first: async () => {
          if (sql.includes("FROM sessions") && sql.includes("JOIN users")) return {
            id: "member-1", role: "student", email_verified_at: "2026-11-29T00:00:00.000Z"
          };
          if (sql.includes("FROM memberships m")) return {
            id: "membership-1", membership_type: "monthly", status: "active",
            starts_at: new Date(Date.now() - 86400000).toISOString(), ends_at: new Date(Date.now() + 86400000).toISOString(),
            payment_status: "succeeded", payment_verified_at: "2026-11-29T00:00:00.000Z", amount_minor: 300, currency: "USD"
          };
          if (sql.includes("SELECT id, title, provider")) return {
            id: "scholarship-1", title: "Test Scholarship", provider: "Example University"
          };
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 0 } })
      };
      return prepared;
    }
  }
  const response = await worker.fetch(request("/api/scholarships/scholarship-1", {
    headers: { cookie: "fas_session=member-token" }
  }), { DB: new MemberDB() });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.scholarship.provider, "Example University");
});

test("unsupported public study-level filters are rejected", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/scholarships?level=Anything"), { DB: db });
  assert.equal(response.status, 400);
  assert.equal(db.statements.length, 0);
});

test("admin cannot place the provider name in public title or eligibility text", async () => {
  class PublicTitleDB extends MockD1 {
    prepare(sql) {
      const statement={sql,values:[]};this.statements.push(statement);
      const prepared={
        bind:(...values)=>{statement.values=values;return prepared;},
        first:async()=>{
          if(sql.includes("FROM sessions JOIN users"))return {id:"admin-1",role:"admin",email_verified_at:"2026-11-01T00:00:00.000Z"};
          if(sql.includes("SELECT id,verification_status,publication_status,provider,public_title,eligibility_summary"))return {
            id:"123e4567-e89b-12d3-a456-426614174000",verification_status:"pending",publication_status:"draft",
            provider:"Zephyrfield University",public_title:"Global Leaders Scholarship",
            eligibility_summary:"Open to applicants from African countries."
          };
          return null;
        },
        all:async()=>({results:[]}),
        run:async()=>({meta:{changes:1}})
      };return prepared;
    }
  }
  const db=new PublicTitleDB();
  const response=await worker.fetch(request("/api/admin/scholarships/123e4567-e89b-12d3-a456-426614174000",{
    method:"PATCH",
    headers:{"content-type":"application/json",origin:"https://app.example.test",cookie:"fas_session=admin-token"},
    body:JSON.stringify({public_title:"Zephyrfield University Global Award"})
  }),{DB:db,APP_ORIGIN:"https://app.example.test"});
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/must not reveal the school or provider/i);
  assert.equal(db.statements.some(item=>item.sql.startsWith("UPDATE scholarships SET")),false);
});

test("publishing requires a previously saved verified state", async () => {
  class AdminMockD1 extends MockD1 {
    prepare(sql) {
      const statement = { sql, values: [] };
      this.statements.push(statement);
      const prepared = {
        bind: (...values) => { statement.values = values; return prepared; },
        first: async () => {
          if (sql.includes("FROM sessions JOIN users")) return { id: "admin-1", role: "admin", email_verified_at: "2026-11-29T00:00:00.000Z" };
          if (sql.includes("SELECT id,verification_status,publication_status")) {
            return { id: "123e4567-e89b-12d3-a456-426614174000", verification_status: "pending", publication_status: "draft" };
          }
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 0 } })
      };
      return prepared;
    }
  }
  const token = "test-session-token";
  const response = await worker.fetch(request("/api/admin/scholarships/123e4567-e89b-12d3-a456-426614174000", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      origin: "https://app.example.test",
      cookie: "fas_session=" + token
    },
    body: JSON.stringify({ publication_status: "published" })
  }), { DB: new AdminMockD1(), APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /separate step/);
});

test("changing an official source requires resetting verification and publication", async () => {
  class AdminMockD1 extends MockD1 {
    prepare(sql) {
      const statement = { sql, values: [] };
      this.statements.push(statement);
      const prepared = {
        bind: (...values) => { statement.values = values; return prepared; },
        first: async () => {
          if (sql.includes("FROM sessions JOIN users")) return { id: "admin-1", role: "admin", email_verified_at: "2026-11-29T00:00:00.000Z" };
          if (sql.includes("SELECT id,verification_status,publication_status")) {
            return { id: "123e4567-e89b-12d3-a456-426614174000", verification_status: "verified", publication_status: "published" };
          }
          if (sql.includes("SELECT official_url FROM scholarships")) return { official_url: "https://old.example.org/scholarships" };
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 0 } })
      };
      return prepared;
    }
  }
  const response = await worker.fetch(request("/api/admin/scholarships/123e4567-e89b-12d3-a456-426614174000", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      origin: "https://app.example.test",
      cookie: "fas_session=test-session-token"
    },
    body: JSON.stringify({ official_url: "https://new.example.org/scholarships" })
  }), { DB: new AdminMockD1(), APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /resetting verification_status/);
});

function studentRequest(path, method, body) {
  return request(path, {
    method,
    headers: {
      cookie: "fas_session=valid-test-session",
      origin: "https://app.example.test",
      ...(body ? { "content-type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

class StudentMockD1 extends MockD1 {
  prepare(sql) {
    const statement = { sql, values: [] };
    this.statements.push(statement);
    const prepared = {
      bind: (...values) => { statement.values = values; return prepared; },
      first: async () => {
        if (sql.includes("FROM sessions JOIN users")) return {
          id: "student-1", email: "student@example.test", full_name: "Test Student", country_of_residence: "Kenya", email_verified_at: "2026-11-29T00:00:00.000Z", preferred_destinations: '["Canada"]'
        };
        if (sql.includes("FROM scholarships WHERE id =")) return null;
        if (sql.includes("FROM applications WHERE id = ? AND user_id = ?")) return null;
        if (sql.includes("FROM memberships m")) return {
          id: "annual-membership-1", membership_type: "annual", status: "active",
          starts_at: "2026-11-28 00:00:00", ends_at: new Date(Date.now() + 30 * 86400000).toISOString(),
          payment_status: "succeeded", payment_verified_at: "2026-11-28 00:00:00", amount_minor: 2000, currency: "USD"
        };
        return null;
      },
      all: async () => ({ results: [] }),
      run: async () => ({ meta: { changes: 0 } })
    };
    return prepared;
  }
}

test("student membership status shows the current plan and its expiry date", async () => {
  const db = new StudentMockD1();
  const response = await worker.fetch(studentRequest("/api/student/membership", "GET"), {
    DB: db, APP_ORIGIN: "https://app.example.test"
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.membership.active, true);
  assert.equal(data.membership.type, "annual");
  assert.equal(data.membership.plan_label, "Annual Premium");
  assert.ok(Date.parse(data.membership.expires_at) > Date.now());
  assert.equal(data.membership.auto_renews, false);
  assert.equal(data.payments_enabled, false);
  assert.deepEqual(data.plans.map(plan => [plan.type, plan.amount_minor, plan.currency]),
    [["monthly", 300, "USD"], ["annual", 2000, "USD"]]);
  assert.deepEqual(data.premium_features, [
    "saved_scholarships", "application_tracker", "deadline_watch",
    "private_application_notes", "personalised_recommendations"
  ]);
  const query = db.statements.find(item => item.sql.includes("FROM memberships m"));
  assert.deepEqual(query.values, ["student-1"]);
});

test("unpaid student membership endpoint returns no active plan", async () => {
  class UnpaidStudentDB extends StudentMockD1 {
    prepare(sql) {
      const prepared = super.prepare(sql);
      if (!sql.includes("FROM memberships m")) return prepared;
      return {
        bind: (...values) => { prepared.bind(...values); return {
          first: async () => null,
          all: prepared.all,
          run: prepared.run
        }; }
      };
    }
  }
  const response = await worker.fetch(studentRequest("/api/student/membership", "GET"), {
    DB: new UnpaidStudentDB(), APP_ORIGIN: "https://app.example.test"
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.membership, {
    active: false, status: "none", type: null, plan_label: null, legacy: false,
    starts_at: null, expires_at: null, auto_renews: false
  });
});

test("unpaid students cannot access premium endpoints", async () => {
  class UnpaidStudentDB extends StudentMockD1 {
    prepare(sql) {
      const prepared = super.prepare(sql);
      if (!sql.includes("FROM memberships m")) return prepared;
      return {
        bind: (...values) => { prepared.bind(...values); return {
          first: async () => null,
          all: prepared.all,
          run: prepared.run
        }; }
      };
    }
  }
  const requests = [
    ["/api/student/recommendations", "GET"],
    ["/api/student/saved", "GET"],
    ["/api/student/saved", "POST", { scholarship_id: "scholarship-1" }],
    ["/api/student/saved/scholarship-1", "DELETE"],
    ["/api/student/applications", "GET"],
    ["/api/student/applications", "POST", { scholarship_id: "scholarship-1", status: "interested" }],
    ["/api/student/applications/123e4567-e89b-12d3-a456-426614174000", "PATCH", { status: "submitted" }]
  ];
  for (const [path, method, body] of requests) {
    const db = new UnpaidStudentDB();
    const response = await worker.fetch(studentRequest(path, method, body), {
      DB: db, APP_ORIGIN: "https://app.example.test"
    });
    assert.equal(response.status, 402, method + " " + path);
    const data = await response.json();
    assert.equal(data.code, "PREMIUM_MEMBERSHIP_REQUIRED");
    assert.equal(Object.hasOwn(data, "price"), false);
    assert.deepEqual(data.plans.map(plan => [plan.type, plan.amount_minor, plan.currency, plan.term]),
      [["monthly", 300, "USD", "month"], ["annual", 2000, "USD", "year"]]);
    assert.equal(db.statements.some(item => /^(INSERT|UPDATE|DELETE)/i.test(item.sql.trim())), false);
  }
});

test("student profile remains available without premium membership", async () => {
  class UnpaidStudentDB extends StudentMockD1 {
    prepare(sql) {
      const prepared = super.prepare(sql);
      if (!sql.includes("FROM memberships m")) return prepared;
      return {
        bind: (...values) => { prepared.bind(...values); return {
          first: async () => null,
          all: prepared.all,
          run: prepared.run
        }; }
      };
    }
  }
  const response = await worker.fetch(studentRequest("/api/student/profile", "GET"), {
    DB: new UnpaidStudentDB(), APP_ORIGIN: "https://app.example.test"
  });
  assert.equal(response.status, 200);
});

test("students cannot save a scholarship that is not verified and published", async () => {
  const db = new StudentMockD1();
  const response = await worker.fetch(studentRequest("/api/student/saved", "POST", {
    scholarship_id: "not-public-scholarship"
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /not available to save/);
  assert.ok(db.statements.some(item => item.sql.includes("publication_status = 'published'") && item.sql.includes("verification_status = 'verified'")));
});

test("students cannot track a scholarship that is not verified and published", async () => {
  const db = new StudentMockD1();
  const response = await worker.fetch(studentRequest("/api/student/applications", "POST", {
    scholarship_id: "not-public-scholarship",
    status: "interested"
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /not available for tracking/);
  assert.ok(db.statements.some(item => item.sql.includes("publication_status = 'published'") && item.sql.includes("verification_status = 'verified'")));
});

test("students cannot update another user's application", async () => {
  const db = new StudentMockD1();
  const response = await worker.fetch(studentRequest("/api/student/applications/another-users-id", "PATCH", {
    status: "submitted"
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /Application not found/);
  assert.ok(db.statements.some(item => item.sql.includes("WHERE id = ? AND user_id = ?")));
});


test("students can read their own profile without exposing editable email", async () => {
  const db = new StudentMockD1();
  const response = await worker.fetch(studentRequest("/api/student/profile", "GET"), {
    DB: db, APP_ORIGIN: "https://app.example.test"
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.profile.email, "student@example.test");
  assert.equal(data.profile.full_name, "Test Student");
  assert.deepEqual(data.profile.preferred_destinations, ["Canada"]);
  assert.ok(db.statements.some(item => item.sql.includes("preferred_destinations")));
});

test("students can update name, residence and validated study destinations", async () => {
  const db = new StudentMockD1();
  const response = await worker.fetch(studentRequest("/api/student/profile", "PATCH", {
    full_name: " Updated Student ",
    country_of_residence: "Kenya",
    preferred_destinations: ["United Kingdom", "Canada"]
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.profile.full_name, "Updated Student");
  assert.deepEqual(data.profile.preferred_destinations, ["United Kingdom", "Canada"]);
  const update = db.statements.find(item => item.sql.includes("UPDATE users"));
  assert.ok(update);
  assert.deepEqual(update.values, ["Updated Student", "Kenya", '["United Kingdom","Canada"]', "student-1"]);
});

test("student profile rejects invalid or duplicate destinations", async () => {
  for (const destinations of [["Mars"], ["Canada", "Canada"], Array(11).fill("Canada")]) {
    const response = await worker.fetch(studentRequest("/api/student/profile", "PATCH", {
      preferred_destinations: destinations
    }), { DB: new StudentMockD1(), APP_ORIGIN: "https://app.example.test" });
    assert.equal(response.status, 400);
  }
});

test("student profile cannot be used to change email or other protected fields", async () => {
  const db = new StudentMockD1();
  const response = await worker.fetch(studentRequest("/api/student/profile", "PATCH", {
    email: "attacker@example.test"
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 400);
  assert.equal(db.statements.some(item => item.sql.includes("UPDATE users")), false);
});

test("student profile updates require the configured application origin", async () => {
  const db = new StudentMockD1();
  const req = request("/api/student/profile", {
    method: "PATCH",
    headers: { cookie: "fas_session=valid-test-session", origin: "https://attacker.example.test", "content-type": "application/json" },
    body: JSON.stringify({ full_name: "Changed Name" })
  });
  const response = await worker.fetch(req, { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 403);
  assert.equal(db.statements.some(item => item.sql.includes("UPDATE users")), false);
});


test("student recommendations are private and limited to preferred verified destinations", async () => {
  const db = new StudentMockD1();
  const response = await worker.fetch(studentRequest("/api/student/recommendations", "GET"), {
    DB: db, APP_ORIGIN: "https://app.example.test"
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.scholarships, []);
  assert.ok(db.statements.some(item =>
    item.sql.includes("destination_country IN (SELECT value FROM json_each(?))") &&
    item.sql.includes("publication_status = 'published'") &&
    item.sql.includes("verification_status = 'verified'") &&
    item.values[0] === '["Canada"]'
  ));
});

test("student recommendations require an authenticated session", async () => {
  const response = await worker.fetch(request("/api/student/recommendations"), { DB: new MockD1() });
  assert.equal(response.status, 401);
});

test("accepting a discovery candidate never verifies or publishes it", async () => {
  class CandidateReviewDB extends MockD1 {
    prepare(sql) {
      const statement={sql,values:[]};this.statements.push(statement);
      const prepared={
        bind:(...values)=>{statement.values=values;return prepared;},
        first:async()=>{
          if(sql.includes("FROM sessions JOIN users"))return {id:"admin-1",role:"admin",email_verified_at:"2026-11-01T00:00:00.000Z"};
          if(sql.includes("SELECT * FROM scholarship_candidates WHERE id=?"))return {
            id:"123e4567-e89b-12d3-a456-426614174000",
            title:"Example award",provider:"Example University",destination_country:"Canada",
            official_url:"https://university.example/scholarships",scholarship_id:null,review_status:"pending"
          };
          return null;
        },
        all:async()=>({results:[]}),
        run:async()=>({meta:{changes:1}})
      };return prepared;
    }
  }
  const db=new CandidateReviewDB();
  const response=await worker.fetch(request("/api/admin/discovery/candidates/123e4567-e89b-12d3-a456-426614174000",{
    method:"PATCH",
    headers:{"content-type":"application/json",origin:"https://app.example.test",cookie:"fas_session=admin-token"},
    body:JSON.stringify({review_status:"accepted",review_notes:"Reviewed official source."})
  }),{DB:db,APP_ORIGIN:"https://app.example.test"});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.review_status,"accepted");
  assert.match(result.message,/not been verified or published/i);
  assert.equal(db.statements.some(item=>item.sql.includes("INSERT INTO scholarships")),false);
  assert.equal(db.statements.some(item=>item.sql.includes("UPDATE scholarships")),false);
  assert.ok(db.statements.some(item=>item.sql.includes("UPDATE scholarship_candidates SET review_status")));
});

test("candidate field review rejects evidence not present in saved extraction", async () => {
  class FieldReviewDB extends MockD1 {
    prepare(sql) {
      const statement={sql,values:[]};this.statements.push(statement);
      const prepared={
        bind:(...values)=>{statement.values=values;return prepared;},
        first:async()=>{
          if(sql.includes("FROM sessions JOIN users"))return {id:"admin-1",role:"admin",email_verified_at:"2026-11-01T00:00:00.000Z"};
          if(sql.includes("SELECT id,official_url,extracted_data_json FROM scholarship_candidates"))return {
            id:"123e4567-e89b-12d3-a456-426614174000",
            official_url:"https://university.example/scholarships",
            extracted_data_json:JSON.stringify({structured_suggestions:{funding:[{value:"Full tuition",evidence:"Full tuition is covered."}]}})
          };
          return null;
        },
        all:async()=>({results:[]}),
        run:async()=>({meta:{changes:1}})
      };return prepared;
    }
  }
  const db=new FieldReviewDB();
  const response=await worker.fetch(request("/api/admin/discovery/candidates/123e4567-e89b-12d3-a456-426614174000/field-reviews",{
    method:"POST",headers:{"content-type":"application/json",origin:"https://app.example.test",cookie:"fas_session=admin-token"},
    body:JSON.stringify({field_key:"funding",suggested_value:"Full tuition",evidence_text:"Tuition is guaranteed.",source_url:"https://university.example/scholarships",decision:"approved"})
  }),{DB:db,APP_ORIGIN:"https://app.example.test"});
  assert.equal(response.status,409);
  assert.equal(db.statements.some(x=>x.sql.includes("INSERT INTO candidate_field_reviews")),false);
});

test("candidate field review records needs-follow-up decisions for exact saved evidence", async () => {
  class FieldReviewDB extends MockD1 {
    prepare(sql) {
      const statement={sql,values:[]};this.statements.push(statement);
      const prepared={
        bind:(...values)=>{statement.values=values;return prepared;},
        first:async()=>{
          if(sql.includes("FROM sessions JOIN users"))return {id:"admin-1",role:"admin",email_verified_at:"2026-11-01T00:00:00.000Z"};
          if(sql.includes("SELECT id,official_url,extracted_data_json FROM scholarship_candidates"))return {
            id:"123e4567-e89b-12d3-a456-426614174000",
            official_url:"https://university.example/scholarships",
            extracted_data_json:JSON.stringify({structured_suggestions:{funding:[{value:"Full tuition",evidence:"Full tuition is covered."}]}})
          };
          return null;
        },
        all:async()=>({results:[]}),
        run:async()=>({meta:{changes:1}})
      };return prepared;
    }
  }
  const db=new FieldReviewDB();
  const response=await worker.fetch(request("/api/admin/discovery/candidates/123e4567-e89b-12d3-a456-426614174000/field-reviews",{
    method:"POST",headers:{"content-type":"application/json",origin:"https://app.example.test",cookie:"fas_session=admin-token"},
    body:JSON.stringify({field_key:"funding",suggested_value:"Full tuition",evidence_text:"Full tuition is covered.",source_url:"https://university.example/scholarships",decision:"needs_follow_up"})
  }),{DB:db,APP_ORIGIN:"https://app.example.test"});
  assert.equal(response.status,201);
  assert.equal((await response.json()).decision,"needs_follow_up");
  const insert=db.statements.find(x=>x.sql.includes("INSERT INTO candidate_field_reviews"));
  assert.equal(insert.values[6],"needs_follow_up");
});

test("admin discovery summary reports candidate, field-review and run totals", async () => {
  class SummaryDB extends MockD1 {
    prepare(sql) {
      const statement={sql,values:[]};this.statements.push(statement);
      const prepared={
        bind:(...values)=>{statement.values=values;return prepared;},
        first:async()=>sql.includes("FROM sessions JOIN users")?{id:"admin-1",role:"admin",email_verified_at:"2026-11-01T00:00:00.000Z"}:null,
        all:async()=>{
          if(sql.includes("GROUP BY review_status"))return {results:[{review_status:"pending",total:3},{review_status:"accepted",total:1}]};
          if(sql.includes("GROUP BY decision"))return {results:[{decision:"approved",total:4},{decision:"needs_follow_up",total:2}]};
          if(sql.includes("GROUP BY status"))return {results:[{status:"completed",total:5},{status:"failed",total:1}]};
          return {results:[]};
        },
        run:async()=>({meta:{changes:1}})
      };return prepared;
    }
  }
  const response=await worker.fetch(request("/api/admin/discovery/summary",{
    headers:{cookie:"fas_session=admin-token"}
  }),{DB:new SummaryDB()});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{
    candidates:{pending:3,accepted:1},
    field_reviews:{approved:4,needs_follow_up:2},
    runs:{completed:5,failed:1}
  });
});


test("scheduled discovery checks only active registered sources that are due", async () => {
  const db = new MockD1();
  const result = await runScheduledDiscovery({ DB: db }, 5);
  assert.deepEqual(result, { checked: 0, results: [] });
  assert.match(db.statements[0].sql, /WHERE is_active=1/);
  assert.match(db.statements[0].sql, /last_checked_at IS NULL/);
  assert.equal(db.statements[0].values[0], 5);
});

test("scheduled discovery safely skips when D1 is unavailable", async () => {
  const result = await runScheduledDiscovery({}, 5);
  assert.equal(result.skipped, true);
  assert.equal(result.checked, 0);
});


test("public scholarship summary counts only verified published records", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/scholarships/summary"), { DB: db });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data, {
    full_scholarships: 0,
    partial_scholarships: 0,
    basis: "currently_open_verified_opportunities"
  });
  assert.deepEqual(Object.keys(data).sort(), ["basis", "full_scholarships", "partial_scholarships"]);
  assert.match(db.statements[0].sql, /publication_status = 'published'/);
  assert.match(db.statements[0].sql, /verification_status = 'verified'/);
  assert.match(db.statements[0].sql, /application_deadline IS NULL OR application_deadline >= date\('now'\)/);
  assert.match(db.statements[0].sql, /funding_type = 'fully_funded'/);
  assert.match(db.statements[0].sql, /'partially_funded', 'tuition_only', 'stipend'/);
});

test("free scholarship listings are paginated", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/scholarships?limit=20&offset=40"), { DB: db });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.access, "public");
  assert.equal(data.offset, 40);
  assert.equal(data.has_more, false);
  assert.deepEqual(db.statements.at(-1).values, [21, 40]);
});

test("public scholarship pagination rejects invalid offsets", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/scholarships?offset=-1"), { DB: db });
  assert.equal(response.status, 400);
  assert.equal(db.statements.length, 0);
});


test("API responses include baseline browser security headers", async () => {
  const response = await worker.fetch(request("/api/health"), {
    DB: new MockD1(), APP_ENV: "test"
  });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000");
  assert.equal(response.headers.get("permissions-policy"), "camera=(), microphone=(), geolocation=()");
  assert.equal(response.headers.get("referrer-policy"), "same-origin");
});

test("delegated student responses retain baseline security headers", async () => {
  const response = await worker.fetch(request("/api/student/saved"), { DB: new MockD1() });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000");
});


test("scheduled maintenance removes only expired sessions", async () => {
  const db = new MockD1();
  db.prepare = function(sql) {
    const statement = { sql, values: [] };
    this.statements.push(statement);
    const prepared = {
      bind: (...values) => { statement.values = values; return prepared; },
      run: async () => ({ meta: { changes: 3 } })
    };
    return prepared;
  };
  const now = new Date("2026-11-28T00:00:00.000Z");
  const result = await cleanupExpiredSessions(db, now);
  assert.deepEqual(result, { skipped: false, deleted: 3 });
  assert.match(db.statements[0].sql, /^DELETE FROM sessions WHERE expires_at <= \?$/);
  assert.deepEqual(db.statements[0].values, [now.toISOString()]);
});

test("session cleanup safely skips when D1 is unavailable", async () => {
  assert.deepEqual(await cleanupExpiredSessions(null), { skipped: true, deleted: 0 });
});


test("admin user directory is authenticated, paginated and includes membership status", async () => {
  class AdminUsersDB extends MockD1 {
    prepare(sql) {
      const statement = { sql, values: [] }; this.statements.push(statement);
      const prepared = {
        bind: (...values) => { statement.values = values; return prepared; },
        first: async () => sql.includes("FROM sessions JOIN users") ? { id: "admin-1", role: "admin", email_verified_at: "2026-11-29T00:00:00.000Z" } : null,
        all: async () => sql.includes("LEFT JOIN memberships")
          ? { results: [{ id: "student-1", email: "student@example.test", membership_status: null }] }
          : { results: [] },
        run: async () => ({ meta: { changes: 0 } })
      };
      return prepared;
    }
  }
  const db = new AdminUsersDB();
  const response = await worker.fetch(request("/api/admin/users?limit=10&offset=20", {
    headers: { cookie: "fas_session=admin-token" }
  }), { DB: db });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.users[0].email, "student@example.test");
  assert.equal(data.users[0].membership_status, null);
  for (const field of ["password_hash", "token_hash", "session_token", "payment_payload"]) assert.equal(Object.hasOwn(data.users[0], field), false);
  assert.deepEqual(db.statements.find(x => x.sql.includes("LEFT JOIN memberships")).values, [11, 20]);
});

test("admin user directory rejects invalid pagination", async () => {
  class AuthDB extends MockD1 {
    prepare(sql) {
      const prepared = {
        bind: () => prepared,
        first: async () => sql.includes("FROM sessions JOIN users") ? { id: "admin-1", role: "admin", email_verified_at: "2026-11-29T00:00:00.000Z" } : null,
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 0 } })
      };
      return prepared;
    }
  }
  const response = await worker.fetch(request("/api/admin/users?limit=500", {
    headers: { cookie: "fas_session=admin-token" }
  }), { DB: new AuthDB() });
  assert.equal(response.status, 400);
});

test("admin audit log is authenticated and returns actor context", async () => {
  class AuditDB extends MockD1 {
    prepare(sql) {
      const statement = { sql, values: [] }; this.statements.push(statement);
      const prepared = {
        bind: (...values) => { statement.values = values; return prepared; },
        first: async () => sql.includes("FROM sessions JOIN users") ? { id: "admin-1", role: "admin", email_verified_at: "2026-11-29T00:00:00.000Z" } : null,
        all: async () => sql.includes("FROM audit_logs")
          ? { results: [{ action: "scholarship.updated", actor_email: "admin@example.test" }] }
          : { results: [] },
        run: async () => ({ meta: { changes: 0 } })
      };
      return prepared;
    }
  }
  const db = new AuditDB();
  const response = await worker.fetch(request("/api/admin/audit-logs?limit=5", {
    headers: { cookie: "fas_session=admin-token" }
  }), { DB: db });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).audit_logs[0].actor_email, "admin@example.test");
  assert.deepEqual(db.statements.find(x => x.sql.includes("FROM audit_logs")).values, [6, 0]);
});

test("admin user and audit endpoints reject unauthenticated access", async () => {
  for (const path of ["/api/admin/users", "/api/admin/audit-logs"]) {
    const response = await worker.fetch(request(path), { DB: new MockD1() });
    assert.equal(response.status, 403);
  }
});


test("admin pagination rejects partially numeric query values", async () => {
  class AuthDB extends MockD1 {
    prepare(sql) {
      const prepared = {
        bind: () => prepared,
        first: async () => sql.includes("FROM sessions JOIN users") ? { id: "admin-1", role: "admin", email_verified_at: "2026-11-29T00:00:00.000Z" } : null,
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 0 } })
      };
      return prepared;
    }
  }
  for (const path of ["/api/admin/users?limit=10items", "/api/admin/audit-logs?offset=2.5"]) {
    const response = await worker.fetch(request(path, {
      headers: { cookie: "fas_session=admin-token" }
    }), { DB: new AuthDB() });
    assert.equal(response.status, 400);
  }
});

test("student-role sessions cannot access administrative read APIs", async () => {
  class StudentRoleDB extends MockD1 {
    prepare(sql) {
      const prepared = {
        bind: () => prepared,
        first: async () => sql.includes("FROM sessions JOIN users") ? { id: "student-1", role: "student" } : null,
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 0 } })
      };
      return prepared;
    }
  }
  for (const path of ["/api/admin/users", "/api/admin/audit-logs"]) {
    const response = await worker.fetch(request(path, {
      headers: { cookie: "fas_session=student-token" }
    }), { DB: new StudentRoleDB() });
    assert.equal(response.status, 403);
  }
});

test("email verification request requires a signed-in account", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/auth/verification/request", {
    method: "POST",
    headers: { origin: "https://app.example.test" }
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 401);
});

test("password reset request uses a generic response for unknown accounts", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/auth/password/forgot", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://app.example.test" },
    body: JSON.stringify({ email: "unknown@example.test" })
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 200);
  assert.match((await response.json()).message, /If an account matches/);
});

test("password reset rejects malformed or short tokens before database access", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/auth/password/reset", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://app.example.test" },
    body: JSON.stringify({ token: "short", password: "a-secure-new-password" })
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /invalid or expired/);
  assert.equal(db.statements.length, 0);
});

test("email confirmation rejects an untrusted origin before token lookup", async () => {
  const db = new MockD1();
  const response = await worker.fetch(request("/api/auth/verification/confirm", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://attacker.example" },
    body: JSON.stringify({ token: "a-valid-looking-token-value-123456" })
  }), { DB: db, APP_ORIGIN: "https://app.example.test" });
  assert.equal(response.status, 403);
  assert.equal(db.statements.length, 0);
});



test("official source registration accepts www subdomains and stores the normalized official domain", async () => {
  class SourceRegistrationDB extends MockD1 {
    prepare(sql) {
      const statement={sql,values:[]};this.statements.push(statement);
      const prepared={
        bind:(...values)=>{statement.values=values;return prepared;},
        first:async()=>sql.includes("FROM sessions JOIN users")?{id:"admin-1",role:"admin",email_verified_at:"2026-11-01T00:00:00.000Z"}:null,
        all:async()=>({results:[]}),
        run:async()=>({meta:{changes:1}})
      };return prepared;
    }
  }
  const db=new SourceRegistrationDB();
  const response=await worker.fetch(request("/api/admin/discovery/sources",{
    method:"POST",
    headers:{"content-type":"application/json",origin:"https://app.example.test",cookie:"fas_session=admin-token"},
    body:JSON.stringify({
      name:"Example University",
      official_domain:"example.edu",
      source_url:"https://www.example.edu/scholarships",
      source_type:"university",
      country:"United Kingdom",
      check_frequency_days:14
    })
  }),{DB:db,APP_ORIGIN:"https://app.example.test"});
  assert.equal(response.status,201);
  const insert=db.statements.find(x=>x.sql.includes("INSERT INTO scholarship_sources"));
  assert.equal(insert.values[2],"example.edu");
  assert.equal(insert.values[3],"https://www.example.edu/scholarships");
});
