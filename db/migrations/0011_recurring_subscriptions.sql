-- Recurring membership billing foundation. Apply to development only after review.
-- Existing lifetime memberships and payments remain intact for backward compatibility.

CREATE TABLE IF NOT EXISTS payment_intents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_key TEXT NOT NULL CHECK (plan_key IN ('monthly', 'annual')),
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  provider TEXT NOT NULL DEFAULT 'paystack',
  provider_plan_code TEXT NOT NULL,
  provider_reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'succeeded', 'failed', 'cancelled')),
  authorization_url TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_payment_intents_user_status
  ON payment_intents(user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  plan_key TEXT NOT NULL CHECK (plan_key IN ('monthly', 'annual')),
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  provider TEXT NOT NULL DEFAULT 'paystack',
  provider_subscription_code TEXT UNIQUE,
  provider_customer_code TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'non_renewing', 'attention', 'cancelled', 'expired')),
  starts_at TEXT NOT NULL,
  current_period_end TEXT NOT NULL,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0 CHECK (cancel_at_period_end IN (0, 1)),
  last_payment_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status_period
  ON subscriptions(status, current_period_end);

CREATE TABLE IF NOT EXISTS subscription_payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subscription_id TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
  payment_intent_id TEXT REFERENCES payment_intents(id) ON DELETE SET NULL,
  provider_reference TEXT NOT NULL UNIQUE,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  status TEXT NOT NULL CHECK (status IN ('succeeded', 'failed', 'refunded')),
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_user
  ON subscription_payments(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS subscription_events (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  provider_reference TEXT,
  payload_summary_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_subscription_events_type_created
  ON subscription_events(event_type, created_at DESC);
