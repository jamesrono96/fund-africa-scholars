import { readJsonLimited } from "./request.js";
import { cancelProviderSubscription } from "./billing.js";
const SESSION_COOKIE = "fas_session";
const LEVELS = new Set(["Undergraduate", "Masters", "PhD", "Postdoctoral", "Diploma", "Certificate"]);
const FUNDING = new Set(["fully_funded", "partially_funded", "tuition_only", "stipend", "unspecified"]);
const VERIFY = new Set(["pending", "verified", "rejected", "needs_review"]);
const PUBLISH = new Set(["draft", "published", "archived"]);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  }});
}
function cookie(request, name) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return null;
}
async function sha256(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
async function adminUser(request, db) {
  const token = cookie(request, SESSION_COOKIE);
  if (!token || token.length > 128) return null;
  const row = await db.prepare("SELECT users.id, users.role, users.email_verified_at FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ? LIMIT 1")
    .bind(await sha256(token), new Date().toISOString()).first();
  return row && row.role === "admin" && row.email_verified_at ? row : null;
}
function originAllowed(request, env) {
  const origin = request.headers.get("Origin");
  const configured = env.APP_ORIGINS || env.APP_ORIGIN || "";
  return Boolean(origin && configured.split(",").map(value => value.trim()).includes(origin));
}
async function bodyJson(request) {
  return readJsonLimited(request, 8192);
}
function stringField(value, max, required = false) {
  if (typeof value !== "string") return required ? null : "";
  const clean = value.trim();
  return clean.length > max || (required && !clean) ? null : clean;
}
function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
}
function validate(input, partial = false) {
  const output = {};
  const required = { title: 180, provider: 180, destination_country: 100, eligibility_summary: 3000, official_url: 2048 };
  for (const [field, max] of Object.entries(required)) {
    if (partial && !(field in input)) continue;
    const value = stringField(input[field], max, !partial);
    if (value === null) return { error: "Invalid or missing " + field.replaceAll("_", " ") + "." };
    if (field === "official_url" && value) {
      try { if (new URL(value).protocol !== "https:") return { error: "Official source URL must use HTTPS." }; }
      catch { return { error: "Enter a valid official source URL." }; }
    }
    output[field] = value;
  }
  for (const field of ["study_levels", "subject_areas"]) {
    if (partial && !(field in input)) continue;
    const values = input[field] ?? [];
    if (!Array.isArray(values) || values.length > 30 || values.some(v => typeof v !== "string" || !v.trim() || v.length > 80)) return { error: "Invalid " + field.replaceAll("_", " ") + "." };
    const unique = [...new Set(values.map(v => v.trim()))];
    if (field === "study_levels" && unique.some(v => !LEVELS.has(v))) return { error: "One or more study levels are not supported." };
    output[field] = JSON.stringify(unique);
  }
  if (!partial || "funding_type" in input) {
    const value = input.funding_type ?? "unspecified";
    if (!FUNDING.has(value)) return { error: "Invalid funding type." };
    output.funding_type = value;
  }
  if (!partial || "funding_details" in input) {
    const value = input.funding_details ?? "";
    if (typeof value !== "string" || value.length > 2000) return { error: "Funding details must be 2,000 characters or fewer." };
    output.funding_details = value.trim();
  }
  if (!partial || "application_deadline" in input) {
    const value = input.application_deadline ?? "";
    if (value !== "" && !validDate(value)) return { error: "Deadline must be a valid YYYY-MM-DD date or blank." };
    output.application_deadline = value || null;
  }
  if (!partial || "source_checked_at" in input) {
    const value = input.source_checked_at ?? new Date().toISOString().slice(0, 10);
    if (!validDate(value)) return { error: "Source checked date must be YYYY-MM-DD." };
    output.source_checked_at = value;
  }
  if ("verification_status" in input) {
    if (!VERIFY.has(input.verification_status)) return { error: "Invalid verification status." };
    output.verification_status = input.verification_status;
  }
  if ("publication_status" in input) {
    if (!PUBLISH.has(input.publication_status)) return { error: "Invalid publication status." };
    output.publication_status = input.publication_status;
  }
  return { value: output };
}
async function audit(db, adminId, action, id, fields = [], targetType = "scholarship") {
  await db.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, details_json) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), adminId, action, targetType, id, JSON.stringify({ changed_fields: fields })).run();
}
export async function handleAdmin(request, env, url) {
  const isMutation = request.method === "POST" || request.method === "PATCH" || request.method === "DELETE";
  if (isMutation && !originAllowed(request, env)) return json({ error: "Request origin is not allowed." }, 403);
  const admin = await adminUser(request, env.DB);
  if (!admin) return json({ error: "Administrator access required." }, 403);

  const cancelSubscriptionMatch = url.pathname.match(/^\/api\/admin\/subscriptions\/([0-9a-f-]{36})\/cancel$/i);
  if (cancelSubscriptionMatch && request.method === "POST") {
    const subscription = await env.DB.prepare(`
      SELECT s.*, u.email FROM subscriptions s
      JOIN users u ON u.id = s.user_id WHERE s.id = ? LIMIT 1
    `).bind(cancelSubscriptionMatch[1]).first();
    if (!subscription) return json({ error: "Subscription not found." }, 404);
    if (!subscription.provider_subscription_code) return json({ error: "Provider subscription reference is unavailable." }, 409);
    if (subscription.status === "non_renewing" || subscription.cancel_at_period_end) {
      return json({ message: "Subscription is already set not to renew." });
    }
    try {
      await cancelProviderSubscription(env, subscription);
      await env.DB.prepare(`
        UPDATE subscriptions SET status = 'non_renewing', cancel_at_period_end = 1,
          updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).bind(subscription.id).run();
      await audit(env.DB, admin.id, "subscription.renewal_cancelled", subscription.id, ["status", "cancel_at_period_end"], "subscription");
      return json({ message: "Future renewals cancelled. Premium access remains active through the paid period." });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Unable to cancel subscription." }, 502);
    }
  }

  if (url.pathname === "/api/admin/subscriptions" && request.method === "GET") {
    const limitValue = Number(url.searchParams.get("limit") || 25);
    const offsetValue = Number(url.searchParams.get("offset") || 0);
    if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > 100 ||
        !Number.isInteger(offsetValue) || offsetValue < 0 || offsetValue > 100000) {
      return json({ error: "Use a limit from 1 to 100 and a non-negative offset." }, 400);
    }
    const result = await env.DB.prepare(`
      SELECT s.id, s.user_id, u.full_name, u.email, s.plan_key, s.currency,
             s.amount_minor, s.status, s.starts_at, s.current_period_end,
             s.cancel_at_period_end, s.last_payment_at, s.created_at, s.updated_at,
             CASE WHEN s.provider_subscription_code IS NOT NULL AND s.status IN ('active', 'attention') AND s.cancel_at_period_end = 0 THEN 1 ELSE 0 END AS can_cancel,
             (SELECT COUNT(*) FROM subscription_payments sp WHERE sp.subscription_id = s.id AND sp.status = 'succeeded') AS successful_payments
      FROM subscriptions s
      JOIN users u ON u.id = s.user_id
      ORDER BY s.updated_at DESC LIMIT ? OFFSET ?
    `).bind(limitValue + 1, offsetValue).all();
    const rows = result.results || [];
    const hasMore = rows.length > limitValue;
    return json({ subscriptions: hasMore ? rows.slice(0, limitValue) : rows,
      count: Math.min(rows.length, limitValue), limit: limitValue, offset: offsetValue, has_more: hasMore });
  }

  if (url.pathname === "/api/admin/users" && request.method === "GET") {
    const limitRaw = url.searchParams.get("limit");
    const offsetRaw = url.searchParams.get("offset");
    const limitValue = limitRaw === null ? 25 : Number(limitRaw);
    const offsetValue = offsetRaw === null ? 0 : Number(offsetRaw);
    if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > 100 ||
        !Number.isInteger(offsetValue) || offsetValue < 0 || offsetValue > 100000) {
      return json({ error: "Use a limit from 1 to 100 and a non-negative offset." }, 400);
    }
    const result = await env.DB.prepare(`
      SELECT u.id, u.email, u.full_name, u.country_of_residence, u.role,
             u.email_verified_at, u.created_at,
             COALESCE(s.status, m.status) AS membership_status,
              COALESCE(s.plan_key, m.membership_type) AS membership_type,
              COALESCE(s.starts_at, m.starts_at) AS membership_starts_at,
              s.current_period_end AS membership_ends_at
       FROM users u
       LEFT JOIN memberships m ON m.user_id = u.id
       LEFT JOIN subscriptions s ON s.user_id = u.id
      ORDER BY u.created_at DESC LIMIT ? OFFSET ?
    `).bind(limitValue + 1, offsetValue).all();
    const rows = result.results || [];
    const hasMore = rows.length > limitValue;
    return json({ users: hasMore ? rows.slice(0, limitValue) : rows,
      count: Math.min(rows.length, limitValue), limit: limitValue, offset: offsetValue, has_more: hasMore });
  }

  if (url.pathname === "/api/admin/audit-logs" && request.method === "GET") {
    const limitRaw = url.searchParams.get("limit");
    const offsetRaw = url.searchParams.get("offset");
    const limitValue = limitRaw === null ? 50 : Number(limitRaw);
    const offsetValue = offsetRaw === null ? 0 : Number(offsetRaw);
    if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > 100 ||
        !Number.isInteger(offsetValue) || offsetValue < 0 || offsetValue > 100000) {
      return json({ error: "Use a limit from 1 to 100 and a non-negative offset." }, 400);
    }
    const result = await env.DB.prepare(`
      SELECT a.id, a.action, a.target_type, a.target_id, a.details_json, a.created_at,
             u.email AS actor_email, u.full_name AS actor_name
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a.actor_user_id
      ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?
    `).bind(limitValue + 1, offsetValue).all();
    const rows = result.results || [];
    const hasMore = rows.length > limitValue;
    return json({ audit_logs: hasMore ? rows.slice(0, limitValue) : rows,
      count: Math.min(rows.length, limitValue), limit: limitValue, offset: offsetValue, has_more: hasMore });
  }

  if (url.pathname === "/api/admin/scholarships" && request.method === "GET") {
    const result = await env.DB.prepare("SELECT id, title, provider, destination_country, study_levels, subject_areas, funding_type, funding_details, eligibility_summary, application_deadline, official_url, source_checked_at, verification_status, publication_status, created_at, updated_at FROM scholarships ORDER BY updated_at DESC LIMIT 200").all();
    return json({ scholarships: result.results || [] });
  }

  if (url.pathname === "/api/admin/scholarships" && request.method === "POST") {
    const parsed = await bodyJson(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const checked = validate(parsed.body);
    if (checked.error) return json({ error: checked.error }, 400);
    const d = checked.value;
    const verification = d.verification_status || "pending";
    const publication = d.publication_status || "draft";
    if (verification === "verified" || publication === "published") return json({ error: "Create the scholarship as a draft first, then complete all seven evidence-backed verification checklist items before marking it verified or publishing it." }, 400);
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO scholarships (id,title,provider,destination_country,study_levels,subject_areas,funding_type,funding_details,eligibility_summary,application_deadline,official_url,source_checked_at,verification_status,publication_status,created_by,updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id,d.title,d.provider,d.destination_country,d.study_levels,d.subject_areas,d.funding_type,d.funding_details,d.eligibility_summary,d.application_deadline,d.official_url,d.source_checked_at,verification,publication,admin.id,admin.id).run();
    await audit(env.DB, admin.id, "scholarship.created", id, Object.keys(d));
    return json({ id, message: "Scholarship created." }, 201);
  }

  const checklistMatch=url.pathname.match(/^\/api\/admin\/scholarships\/([a-f0-9-]{36})\/verification-checklist$/i);
  if(checklistMatch && request.method==="GET"){
    const rows=await env.DB.prepare("SELECT check_key,decision,evidence_url,evidence_excerpt,reviewer_notes,reviewer_id,reviewed_at FROM scholarship_verification_checks WHERE scholarship_id=? ORDER BY check_key").bind(checklistMatch[1]).all();
    return json({checks:rows.results||[]});
  }
  if(checklistMatch && request.method==="POST"){
    const parsed=await bodyJson(request);if(parsed.error)return json({error:parsed.error},400);
    const b=parsed.body,key=stringField(b.check_key,40,true),decision=b.decision;
    const allowed=["official_source","current_intake","eligible_nationalities","study_level","funding_terms","application_deadline","application_route"];
    if(!allowed.includes(key)||!["confirmed","not_applicable","needs_follow_up"].includes(decision)||(decision==="not_applicable"&&key!=="application_deadline"))return json({error:"Choose a valid checklist decision. Only an unpublished application deadline may be marked not applicable."},400);
    const evidenceUrl=stringField(b.evidence_url,2048,true),excerpt=stringField(b.evidence_excerpt,1200,true),notes=stringField(b.reviewer_notes||"",1200);
    if(!evidenceUrl||!excerpt||!notes)return json({error:"An evidence URL and excerpt are required for every checklist decision."},400);
    const scholarship=await env.DB.prepare("SELECT official_url FROM scholarships WHERE id=?").bind(checklistMatch[1]).first();
    if(!scholarship)return json({error:"Scholarship not found."},404);
    let source,evidence;
    try{source=new URL(evidenceUrl);evidence=new URL(scholarship.official_url);}
    catch{return json({error:"Invalid scholarship or evidence URL."},400);}
    if(source.protocol!=="https:"||evidence.protocol!=="https:"||source.hostname.toLowerCase()!==evidence.hostname.toLowerCase())return json({error:"Evidence must come from the scholarship's official HTTPS domain."},400);
    const id=crypto.randomUUID();
    await env.DB.prepare("INSERT INTO scholarship_verification_checks (id,scholarship_id,check_key,decision,evidence_url,evidence_excerpt,reviewer_notes,reviewer_id) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(scholarship_id,check_key) DO UPDATE SET decision=excluded.decision,evidence_url=excluded.evidence_url,evidence_excerpt=excluded.evidence_excerpt,reviewer_notes=excluded.reviewer_notes,reviewer_id=excluded.reviewer_id,reviewed_at=CURRENT_TIMESTAMP")
      .bind(id,checklistMatch[1],key,decision,source.href,excerpt,notes,admin.id).run();
    if(decision==="needs_follow_up"){
      await env.DB.prepare("UPDATE scholarships SET verification_status='needs_review',publication_status='draft',updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(admin.id,checklistMatch[1]).run();
      await audit(env.DB,admin.id,"scholarship.verification_revoked_for_follow_up",checklistMatch[1],{check_key:key});
    }
    await audit(env.DB,admin.id,"scholarship.verification_check_saved",checklistMatch[1],{check_key:key,decision});
    return json({message:"Verification checklist item saved."},201);
  }

  const match = url.pathname.match(/^\/api\/admin\/scholarships\/([a-f0-9-]{36})$/i);
  if (!match) return json({ error: "Not found." }, 404);
  const id = match[1];

  if (request.method === "PATCH") {
    const parsed = await bodyJson(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const checked = validate(parsed.body, true);
    if (checked.error) return json({ error: checked.error }, 400);
    const d = checked.value;
    const old = await env.DB.prepare("SELECT id,verification_status,publication_status FROM scholarships WHERE id = ?").bind(id).first();
    if (!old) return json({ error: "Scholarship not found." }, 404);
    const officialUrlChanged = Object.prototype.hasOwnProperty.call(d, "official_url");
    if (officialUrlChanged) {
      const current = await env.DB.prepare("SELECT official_url FROM scholarships WHERE id = ?").bind(id).first();
      if (current && d.official_url !== current.official_url) {
        if (d.verification_status !== "pending" || d.publication_status !== "draft") {
          return json({ error: "Changing the official source requires resetting verification_status to pending and publication_status to draft in the same update. All evidence must then be reviewed again." }, 409);
        }
      }
    }
    const verification = d.verification_status ?? old.verification_status;
    const publication = d.publication_status ?? old.publication_status;
    if (publication === "published" && old.publication_status !== "published" && old.verification_status !== "verified") {
      return json({ error: "Save verification as a separate step before publishing the scholarship." }, 400);
    }
    if (verification === "verified" || publication === "published") {
      const checklist = await env.DB.prepare("SELECT check_key, decision, evidence_url, evidence_excerpt FROM scholarship_verification_checks WHERE scholarship_id = ?").bind(id).all();
      const checks = checklist.results || [];
      const expected = ["official_source", "current_intake", "eligible_nationalities", "study_level", "funding_terms", "application_deadline", "application_route"];
      const byKey = new Map(checks.map(item => [item.check_key, item]));
      let officialHost = "";
      try { officialHost = new URL(d.official_url || (await env.DB.prepare("SELECT official_url FROM scholarships WHERE id = ?").bind(id).first())?.official_url || "").hostname.toLowerCase(); } catch {}
      const complete = expected.every(key => {
        const item = byKey.get(key);
        if (!item || !["confirmed", "not_applicable"].includes(item.decision) || !item.evidence_excerpt?.trim()) return false;
        try {
          const evidence = new URL(item.evidence_url);
          return evidence.protocol === "https:" && evidence.hostname.toLowerCase() === officialHost &&
            (item.decision !== "not_applicable" || key === "application_deadline");
        } catch { return false; }
      });
      if (!complete) return json({ error: "All seven checklist items must have valid evidence from the current official HTTPS domain. Only the application deadline may be marked not applicable." }, 400);
      if (verification !== "verified") return json({ error: "A scholarship must be marked verified before publication." }, 400);
    }
    const fields = Object.keys(d);
    if (!fields.length) return json({ error: "No valid fields supplied." }, 400);
    const assignments = fields.map(field => field + " = ?").join(", ");
    await env.DB.prepare("UPDATE scholarships SET " + assignments + ", updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .bind(...fields.map(field => d[field]),admin.id,id).run();
    await audit(env.DB,admin.id,"scholarship.updated",id,fields);
    return json({ id, message: "Scholarship updated." });
  }

  if (request.method === "DELETE") {
    const old = await env.DB.prepare("SELECT id FROM scholarships WHERE id = ?").bind(id).first();
    if (!old) return json({ error: "Scholarship not found." }, 404);
    await env.DB.prepare("UPDATE scholarships SET publication_status = 'archived', updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(admin.id,id).run();
    await audit(env.DB,admin.id,"scholarship.archived",id);
    return json({ id, message: "Scholarship archived." });
  }
  return json({ error: "Method not allowed." }, 405);
}
