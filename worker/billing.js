import { readJsonLimited } from "./request.js";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};

const PRICES = Object.freeze({
  monthly: { KES: 25000, USD: 200 },
  annual: { KES: 200000, USD: 1500 }
});

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function cookieValue(request) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === "fas_session") return rest.join("=");
  }
  return null;
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function signedInUser(request, db) {
  const token = cookieValue(request);
  if (!token || token.length > 128) return null;
  return db.prepare(`
    SELECT u.id, u.email, u.role, u.email_verified_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
    LIMIT 1
  `).bind(await sha256(token), new Date().toISOString()).first();
}

function originAllowed(request, env) {
  const origin = request.headers.get("Origin");
  const configured = env.APP_ORIGINS || env.APP_ORIGIN || "";
  return Boolean(origin && configured.split(",").map(value => value.trim()).includes(origin));
}

function testConfiguration(env) {
  return env.PAYMENTS_ENABLED === "true" &&
    env.PAYMENT_MODE === "test" &&
    typeof env.PAYSTACK_SECRET_KEY === "string" &&
    env.PAYSTACK_SECRET_KEY.startsWith("sk_test_");
}

function planFor(planKey, currency) {
  if (!Object.hasOwn(PRICES, planKey) || !Object.hasOwn(PRICES[planKey], currency)) return null;
  const envKey = `PAYSTACK_PLAN_${currency}_${planKey.toUpperCase()}`;
  return {
    planKey,
    currency,
    amountMinor: PRICES[planKey][currency],
    planCodeEnv: envKey
  };
}

function addBillingPeriod(start, planKey) {
  const date = new Date(start);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + (planKey === "annual" ? 12 : 1));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString();
}

async function paystackRequest(env, path, body) {
  const response = await fetch("https://api.paystack.co" + path, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.status !== true) {
    throw new Error("The test payment provider could not complete the request.");
  }
  return payload.data || {};
}

export async function cancelProviderSubscription(env, subscription) {
  if (!testConfiguration(env)) throw new Error("Subscription management is available only in the configured test environment.");
  const code = subscription?.provider_subscription_code;
  if (typeof code !== "string" || !/^SUB_[A-Za-z0-9]+$/.test(code)) {
    throw new Error("The provider subscription reference is not available.");
  }
  const headers = { authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` };
  const fetchedResponse = await fetch("https://api.paystack.co/subscription/" + encodeURIComponent(code), { headers });
  const fetched = await fetchedResponse.json().catch(() => ({}));
  if (!fetchedResponse.ok || fetched.status !== true || !fetched.data?.email_token ||
      fetched.data?.subscription_code !== code || fetched.data?.domain !== "test") {
    throw new Error("The test provider could not verify this subscription for cancellation.");
  }
  if (subscription.email && fetched.data.customer?.email &&
      subscription.email.toLowerCase() !== fetched.data.customer.email.toLowerCase()) {
    throw new Error("The provider subscription does not belong to this account.");
  }
  const disabled = await fetch("https://api.paystack.co/subscription/disable", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ code, token: fetched.data.email_token })
  });
  const result = await disabled.json().catch(() => ({}));
  if (!disabled.ok || result.status !== true) {
    throw new Error("The payment provider could not cancel future renewals.");
  }
  return result.data || {};
}

async function cancelSubscription(request, env) {
  if (!originAllowed(request, env)) return json({ error: "Request origin is not allowed." }, 403);
  const user = await signedInUser(request, env.DB);
  if (!user || user.role !== "student") return json({ error: "Please sign in as a student." }, 401);
  if (!testConfiguration(env)) return json({ error: "Subscription cancellation is available only in the configured test environment." }, 503);
  const subscription = await env.DB.prepare(`
    SELECT s.*, u.email FROM subscriptions s
    JOIN users u ON u.id = s.user_id WHERE s.user_id = ? LIMIT 1
  `).bind(user.id).first();
  if (!subscription || !subscription.provider_subscription_code) {
    return json({ error: "No provider-managed subscription is available to cancel." }, 404);
  }
  if (subscription.status === "non_renewing" || subscription.cancel_at_period_end) {
    return json({ message: "Your subscription is already set not to renew.", cancel_at_period_end: true });
  }
  try {
    await cancelProviderSubscription(env, subscription);
    await env.DB.prepare(`
      UPDATE subscriptions SET status = 'non_renewing', cancel_at_period_end = 1,
        updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(subscription.id).run();
    await env.DB.prepare(`
      INSERT OR IGNORE INTO subscription_events (id, event_key, event_type, payload_summary_json)
      VALUES (?, ?, 'customer.subscription_cancelled', ?)
    `).bind(crypto.randomUUID(), "customer_cancel:" + subscription.id + ":" + Date.now(),
      JSON.stringify({ subscription_id: subscription.id, user_id: user.id })).run();
    return json({ message: "Automatic renewal has been cancelled. Premium access remains available through the paid period.", cancel_at_period_end: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unable to cancel subscription." }, 502);
  }
}

async function verifySignature(rawBody, signature, secret) {
  if (!signature || !secret) return false;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" }, false, ["sign"]
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, rawBody));
  const expected = [...digest].map(byte => byte.toString(16).padStart(2, "0")).join("");
  if (signature.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return mismatch === 0;
}

async function checkout(request, env) {
  if (!originAllowed(request, env)) return json({ error: "Request origin is not allowed." }, 403);
  const user = await signedInUser(request, env.DB);
  if (!user || user.role !== "student") return json({ error: "Please sign in as a student to subscribe." }, 401);
  if (!user.email_verified_at) return json({ error: "Verify your email before subscribing." }, 403);
  if (!testConfiguration(env)) {
    return json({
      error: "Test checkout is not configured. Live payments are disabled. Add Paystack test credentials and test plan codes to the development environment only.",
      code: "TEST_CHECKOUT_NOT_CONFIGURED"
    }, 503);
  }

  const parsed = await readJsonLimited(request, 2048);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const planKey = parsed.body?.plan_key;
  const currency = parsed.body?.currency;
  const plan = planFor(planKey, currency);
  if (!plan) return json({ error: "Choose a valid monthly or annual plan and KES or USD currency." }, 400);
  const planCode = env[plan.planCodeEnv];
  if (typeof planCode !== "string" || !/^PLN_[A-Za-z0-9]+$/.test(planCode)) {
    return json({ error: "The selected test subscription plan has not been configured in Paystack." }, 503);
  }
  const activeSubscription = await env.DB.prepare(`
    SELECT id FROM subscriptions
    WHERE user_id = ? AND status IN ('active', 'non_renewing', 'attention')
      AND current_period_end > ? LIMIT 1
  `).bind(user.id, new Date().toISOString()).first();
  if (activeSubscription) {
    return json({ error: "You already have an active Premium subscription. Duplicate subscriptions are blocked to prevent double billing. Contact support to change your plan." }, 409);
  }
  const lifetimeEntitlement = await env.DB.prepare(`
    SELECT m.id FROM memberships m
    JOIN payments p ON p.id = m.payment_id AND p.user_id = m.user_id
    WHERE m.user_id = ? AND m.membership_type = 'lifetime' AND m.status = 'active'
      AND m.ends_at IS NULL AND p.status = 'succeeded' AND p.verified_at IS NOT NULL
      AND p.amount_minor = 500 AND p.currency = 'USD' LIMIT 1
  `).bind(user.id).first();
  if (lifetimeEntitlement) {
    return json({ error: "Your account already has a valid lifetime Premium entitlement. No new subscription is needed." }, 409);
  }
  const pendingIntent = await env.DB.prepare(`
    SELECT id FROM payment_intents
    WHERE user_id = ? AND status = 'pending'
      AND created_at > datetime('now', '-30 minutes') LIMIT 1
  `).bind(user.id).first();
  if (pendingIntent) {
    return json({ error: "A checkout is already pending. Complete it or wait 30 minutes before starting another." }, 409);
  }

  const reference = "FAS-" + crypto.randomUUID().replaceAll("-", "");
  const intentId = crypto.randomUUID();
  const callbackOrigin = request.headers.get("Origin") || "";
  const callbackPath = new URL(callbackOrigin || "https://invalid.example").hostname.endsWith("github.io")
    ? "/fund-africa-scholars/dashboard.html" : "/dashboard.html";
  const callbackUrl = callbackOrigin ? callbackOrigin + callbackPath + "?billing=return" : undefined;
  await env.DB.prepare(`
    INSERT INTO payment_intents
      (id, user_id, plan_key, currency, amount_minor, provider_plan_code, provider_reference, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
  `).bind(intentId, user.id, planKey, currency, plan.amountMinor, planCode, reference).run();

  try {
    const payload = {
      email: user.email,
      amount: plan.amountMinor,
      currency,
      plan: planCode,
      channels: ["card"],
      reference,
      metadata: { user_id: user.id, plan_key: planKey, currency, environment: "test" },
      ...(callbackUrl ? { callback_url: callbackUrl } : {})
    };
    const result = await paystackRequest(env, "/transaction/initialize", payload);
    if (!result.authorization_url || !result.reference || result.reference !== reference) {
      throw new Error("The test payment provider returned an invalid checkout response.");
    }
    await env.DB.prepare(`
      UPDATE payment_intents SET authorization_url = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status = 'pending'
    `).bind(result.authorization_url, intentId).run();
    return json({ authorization_url: result.authorization_url, reference, mode: "test" });
  } catch (error) {
    await env.DB.prepare(`
      UPDATE payment_intents SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(intentId).run();
    return json({ error: error instanceof Error ? error.message : "Unable to start test checkout." }, 502);
  }
}

async function handleWebhook(request, env) {
  if (!testConfiguration(env)) return json({ error: "Test webhook is not configured." }, 503);
  const rawBody = new Uint8Array(await request.arrayBuffer());
  if (rawBody.length > 65536) return json({ error: "Webhook payload is too large." }, 413);
  if (!(await verifySignature(rawBody, request.headers.get("x-paystack-signature"), env.PAYSTACK_SECRET_KEY))) {
    return json({ error: "Invalid webhook signature." }, 401);
  }
  let event;
  try { event = JSON.parse(new TextDecoder().decode(rawBody)); }
  catch { return json({ error: "Invalid webhook JSON." }, 400); }
  const eventType = event?.event;
  const data = event?.data || {};
  const reference = typeof data.reference === "string" ? data.reference : null;

  if (eventType === "charge.success") {
    if (!reference) return json({ error: "Missing transaction reference." }, 400);
    const priorPayment = await env.DB.prepare(
      "SELECT id FROM subscription_payments WHERE provider_reference = ? LIMIT 1"
    ).bind(reference).first();
    if (priorPayment) return json({ received: true, duplicate: true });

    const intent = await env.DB.prepare(
      "SELECT * FROM payment_intents WHERE provider_reference = ? LIMIT 1"
    ).bind(reference).first();

    const verified = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
      headers: { authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` }
    });
    const verification = await verified.json().catch(() => ({}));
    const transaction = verification.data;
    if (!verified.ok || verification.status !== true || transaction?.status !== "success" ||
        transaction.reference !== reference) {
      return json({ error: "The provider transaction could not be verified." }, 409);
    }

    const now = new Date();
    if (intent) {
      if (intent.status === "succeeded") return json({ received: true, duplicate: true });
      if (Number(transaction.amount) !== intent.amount_minor || transaction.currency !== intent.currency) {
        return json({ error: "The provider transaction did not match the expected test payment." }, 409);
      }
      const existing = await env.DB.prepare(
        "SELECT * FROM subscriptions WHERE user_id = ? LIMIT 1"
      ).bind(intent.user_id).first();
      const existingEnd = existing && new Date(existing.current_period_end) > now
        ? existing.current_period_end : now.toISOString();
      const subscriptionId = existing?.id || crypto.randomUUID();
      let providerSubscriptionCode = data.subscription?.subscription_code || data.subscription_code || existing?.provider_subscription_code || null;
      let providerNextPaymentDate = data.subscription?.next_payment_date || data.next_payment_date || null;
      if (!providerSubscriptionCode || !providerNextPaymentDate) {
        const pendingEvent = await env.DB.prepare(`
          SELECT payload_summary_json FROM subscription_events
          WHERE event_type = 'subscription.create'
            AND json_extract(payload_summary_json, '$.customer_email') = ?
          ORDER BY created_at DESC LIMIT 1
        `).bind((await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(intent.user_id).first())?.email || "").first();
        if (pendingEvent) {
          try {
            const prior = JSON.parse(pendingEvent.payload_summary_json);
            providerSubscriptionCode = providerSubscriptionCode || prior.subscription_code || null;
            providerNextPaymentDate = providerNextPaymentDate || prior.next_payment_date || null;
          } catch {}
        }
      }
      const periodEnd = providerNextPaymentDate && Number.isFinite(Date.parse(providerNextPaymentDate))
        ? new Date(providerNextPaymentDate).toISOString() : addBillingPeriod(existingEnd, intent.plan_key);
      const customerCode = data.customer?.customer_code || existing?.provider_customer_code || null;

      await env.DB.prepare(`
        UPDATE payment_intents SET status = 'succeeded', verified_at = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'pending'
      `).bind(now.toISOString(), intent.id).run();

      await env.DB.prepare(`
        INSERT INTO subscriptions
          (id, user_id, plan_key, currency, amount_minor, provider_subscription_code,
           provider_customer_code, status, starts_at, current_period_end, cancel_at_period_end, last_payment_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, 0, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          plan_key = excluded.plan_key, currency = excluded.currency, amount_minor = excluded.amount_minor,
          provider_subscription_code = COALESCE(excluded.provider_subscription_code, subscriptions.provider_subscription_code),
          provider_customer_code = COALESCE(excluded.provider_customer_code, subscriptions.provider_customer_code),
          status = 'active', current_period_end = excluded.current_period_end,
          cancel_at_period_end = 0, last_payment_at = excluded.last_payment_at, updated_at = CURRENT_TIMESTAMP
      `).bind(subscriptionId, intent.user_id, intent.plan_key, intent.currency, intent.amount_minor,
        providerSubscriptionCode, customerCode, existing?.starts_at || now.toISOString(), periodEnd, now.toISOString()).run();

      const active = await env.DB.prepare("SELECT id FROM subscriptions WHERE user_id = ? LIMIT 1")
        .bind(intent.user_id).first();
      await env.DB.prepare(`
        INSERT OR IGNORE INTO subscription_payments
          (id, user_id, subscription_id, payment_intent_id, provider_reference, amount_minor, currency, status, paid_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'succeeded', ?)
      `).bind(crypto.randomUUID(), intent.user_id, active?.id || subscriptionId, intent.id,
        reference, intent.amount_minor, intent.currency, now.toISOString()).run();
    } else {
      const email = transaction.customer?.email || data.customer?.email;
      const code = data.subscription?.subscription_code || data.subscription_code || null;
      const subscription = await env.DB.prepare(`
        SELECT s.* FROM subscriptions s
        JOIN users u ON u.id = s.user_id
        WHERE (? IS NOT NULL AND s.provider_subscription_code = ?)
           OR (? IS NOT NULL AND u.email = ? COLLATE NOCASE)
        ORDER BY s.updated_at DESC LIMIT 1
      `).bind(code, code, email || null, email || null).first();
      if (!subscription) return json({ error: "No matching subscription was found for this renewal." }, 404);
      if (Number(transaction.amount) !== subscription.amount_minor || transaction.currency !== subscription.currency) {
        return json({ error: "The renewal amount or currency did not match the active plan." }, 409);
      }
      const base = new Date(subscription.current_period_end) > now ? subscription.current_period_end : now.toISOString();
      const providerNextPaymentDate = data.subscription?.next_payment_date || data.next_payment_date || null;
      const periodEnd = providerNextPaymentDate && Number.isFinite(Date.parse(providerNextPaymentDate))
        ? new Date(providerNextPaymentDate).toISOString() : addBillingPeriod(base, subscription.plan_key);
      await env.DB.prepare(`
        UPDATE subscriptions SET status = 'active', current_period_end = ?,
          last_payment_at = ?, cancel_at_period_end = 0, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(periodEnd, now.toISOString(), subscription.id).run();
      await env.DB.prepare(`
        INSERT OR IGNORE INTO subscription_payments
          (id, user_id, subscription_id, payment_intent_id, provider_reference, amount_minor, currency, status, paid_at)
        VALUES (?, ?, ?, NULL, ?, ?, ?, 'succeeded', ?)
      `).bind(crypto.randomUUID(), subscription.user_id, subscription.id,
        reference, subscription.amount_minor, subscription.currency, now.toISOString()).run();
    }
  } else if (eventType === "subscription.create" || eventType === "subscription.not_renew" ||
             eventType === "subscription.disable" || eventType === "invoice.payment_failed") {
    const email = data.customer?.email || data.customer_email;
    if (email) {
      const user = await env.DB.prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE LIMIT 1").bind(email).first();
      if (user) {
        const code = data.subscription_code || data.subscription?.subscription_code || null;
        const nextPayment = data.next_payment_date || data.subscription?.next_payment_date || null;
        if (eventType === "subscription.create") {
          await env.DB.prepare(`
            UPDATE subscriptions SET provider_subscription_code = COALESCE(?, provider_subscription_code),
              provider_customer_code = COALESCE(?, provider_customer_code),
              updated_at = CURRENT_TIMESTAMP WHERE user_id = ?
          `).bind(code, data.customer?.customer_code || null, user.id).run();
        } else if (eventType === "subscription.not_renew") {
          await env.DB.prepare(`
            UPDATE subscriptions SET status = 'non_renewing', cancel_at_period_end = 1, updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ?
          `).bind(user.id).run();
        } else if (eventType === "subscription.disable") {
          await env.DB.prepare(`
            UPDATE subscriptions SET status = 'cancelled', cancel_at_period_end = 1, updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ?
          `).bind(user.id).run();
        } else {
          await env.DB.prepare(`
            UPDATE subscriptions SET status = 'attention', updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ?
          `).bind(user.id).run();
        }
        if (nextPayment && eventType === "subscription.create") {
          await env.DB.prepare("UPDATE subscriptions SET current_period_end = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?")
            .bind(nextPayment, user.id).run();
        }
      }
    }
  }

  const eventKey = eventType + ":" + (reference || data.subscription_code || data.id || await sha256(new TextDecoder().decode(rawBody)));
  await env.DB.prepare(`
    INSERT OR IGNORE INTO subscription_events (id, event_key, event_type, provider_reference, payload_summary_json)
    VALUES (?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), eventKey, eventType || "unknown", reference,
    JSON.stringify({ reference, status: data.status || null, customer_email: data.customer?.email || data.customer_email || null, subscription_code: data.subscription_code || data.subscription?.subscription_code || null, next_payment_date: data.next_payment_date || data.subscription?.next_payment_date || null })).run();
  return json({ received: true });
}

export async function handleBilling(request, env, url) {
  if (url.pathname === "/api/billing/webhook" && request.method === "POST") {
    return handleWebhook(request, env);
  }
  if (url.pathname === "/api/billing/checkout" && request.method === "POST") {
    return checkout(request, env);
  }
  if (url.pathname === "/api/billing/cancel" && request.method === "POST") {
    return cancelSubscription(request, env);
  }
  if (url.pathname === "/api/billing/checkout-status" && request.method === "GET") {
    const user = await signedInUser(request, env.DB);
    if (!user) return json({ error: "Please sign in." }, 401);
    const reference = url.searchParams.get("reference") || "";
    if (!/^FAS-[A-Fa-f0-9]{32}$/.test(reference)) return json({ error: "Invalid payment reference." }, 400);
    const intent = await env.DB.prepare(`
      SELECT plan_key, currency, amount_minor, status, verified_at
      FROM payment_intents WHERE provider_reference = ? AND user_id = ? LIMIT 1
    `).bind(reference, user.id).first();
    return intent ? json({ payment: intent }) : json({ error: "Payment not found." }, 404);
  }
  return json({ error: "Not found." }, 404);
}
