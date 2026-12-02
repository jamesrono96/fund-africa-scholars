// Single source of truth for Fund Africa Scholars membership plans and entitlement checks.
//
// Owner-approved model (2 December 2026): Monthly Premium USD $3 per month and
// Annual Premium USD $20 per year. Both plans unlock exactly the same benefits.
// The earlier USD $5 one-time lifetime plan is no longer offered. Lifetime
// memberships that were already legitimately granted keep working and are never
// converted automatically.
//
// Payments stay switched off until the owner approves a payment provider. Nothing
// in this module creates payments, grants memberships, renews plans or accepts
// payment webhooks.

export const PAYMENTS_ENABLED = false;
export const AUTO_RENEWAL_ENABLED = false;

export const MEMBERSHIP_PLANS = Object.freeze({
  monthly: Object.freeze({
    type: "monthly", label: "Monthly Premium", amount_minor: 300, currency: "USD",
    term: "month", display_price: "USD $3 per month"
  }),
  annual: Object.freeze({
    type: "annual", label: "Annual Premium", amount_minor: 2000, currency: "USD",
    term: "year", display_price: "USD $20 per year"
  })
});

// Retired plan. Kept only so entitlements granted before the pricing change remain valid.
const LEGACY_LIFETIME = Object.freeze({ type: "lifetime", label: "Lifetime membership (legacy, no longer offered)", amount_minor: 500, currency: "USD" });

export const PREMIUM_FEATURES = Object.freeze([
  "saved_scholarships", "application_tracker", "deadline_watch",
  "private_application_notes", "personalised_recommendations"
]);

export function publicPlans() {
  return Object.values(MEMBERSHIP_PLANS).map(plan => ({ ...plan }));
}

// D1 stores CURRENT_TIMESTAMP as "YYYY-MM-DD HH:MM:SS" (UTC); application code writes ISO strings.
export function parseTimestamp(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  let text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) text += "T00:00:00Z";
  else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)) text = text.replace(" ", "T") + "Z";
  const time = Date.parse(text);
  return Number.isNaN(time) ? null : time;
}

function result(active, status, row, plan) {
  const expires = row && parseTimestamp(row.ends_at);
  return {
    active,
    status,
    type: row ? row.membership_type : null,
    plan_label: plan ? plan.label : null,
    legacy: Boolean(active && plan === LEGACY_LIFETIME),
    starts_at: row ? row.starts_at : null,
    expires_at: typeof expires === "number" ? new Date(expires).toISOString() : null,
    auto_renews: false
  };
}

// Decides entitlement from one memberships row joined to its payment. Fails closed:
// anything unknown, unpaid, unverified, not yet started or expired is not active.
export function evaluateMembership(row, now = new Date()) {
  if (!row) return result(false, "none", null, null);
  const plan = MEMBERSHIP_PLANS[row.membership_type] ||
    (row.membership_type === LEGACY_LIFETIME.type ? LEGACY_LIFETIME : null);
  if (!plan) return result(false, "unsupported_plan", row, null);
  if (row.status !== "active") return result(false, String(row.status || "inactive"), row, plan);
  const paid = row.payment_status === "succeeded" && Boolean(row.payment_verified_at) &&
    Number(row.amount_minor) === plan.amount_minor && row.currency === plan.currency;
  if (!paid) return result(false, "payment_not_verified", row, plan);

  const nowMs = now.getTime();
  if (plan === LEGACY_LIFETIME) {
    // Preserved exactly as before the pricing change: valid only with no end date.
    return row.ends_at === null || row.ends_at === undefined
      ? result(true, "active", row, plan)
      : result(false, "ended", row, plan);
  }
  const starts = parseTimestamp(row.starts_at);
  const ends = parseTimestamp(row.ends_at);
  if (starts === null || ends === null) return result(false, "invalid_term", row, plan);
  if (nowMs < starts) return result(false, "not_started", row, plan);
  if (nowMs >= ends) return result(false, "expired", row, plan);
  return result(true, "active", row, plan);
}

// Read-only summary for the administrator directory. Uses the same decision as student
// access, so a row that merely says "active" is never reported as a paid subscription.
export function describeEntitlement(row, now = new Date()) {
  const decision = evaluateMembership(row, now);
  let state = "inactive";
  if (decision.active) state = decision.legacy ? "active_legacy" : "active";
  else if (decision.status === "none") state = "none";
  else if (decision.status === "expired" || decision.status === "ended") state = "expired";
  else if (decision.status === "not_started") state = "not_started";
  else if (decision.status === "refunded" || row.payment_status === "refunded") state = "refunded";
  else if (decision.status === "revoked") state = "revoked";
  else if (decision.status === "payment_not_verified") state = "unverified";
  return { active: decision.active, state, reason: decision.status, plan_label: decision.plan_label, expires_at: decision.expires_at };
}

export async function membershipFor(db, userId, now = new Date()) {
  const row = await db.prepare(`
    SELECT m.id, m.membership_type, m.status, m.starts_at, m.ends_at,
           p.status AS payment_status, p.verified_at AS payment_verified_at,
           p.amount_minor, p.currency
    FROM memberships m
    JOIN payments p ON p.id = m.payment_id AND p.user_id = m.user_id
    WHERE m.user_id = ?
    LIMIT 1
  `).bind(userId).first();
  return evaluateMembership(row, now);
}

export const MEMBERSHIP_REQUIRED_MESSAGE =
  "This is a premium feature. An active Premium membership is required: USD $3 per month or USD $20 per year. Payment activation is not available yet.";

export function membershipRequiredBody(message = MEMBERSHIP_REQUIRED_MESSAGE) {
  return { error: message, code: "PREMIUM_MEMBERSHIP_REQUIRED", plans: publicPlans(), payments_enabled: PAYMENTS_ENABLED };
}
