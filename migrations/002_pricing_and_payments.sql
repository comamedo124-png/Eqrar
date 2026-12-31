BEGIN;
ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS unit_count integer NOT NULL DEFAULT 1 CHECK (unit_count BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS agreed_fee numeric(10,2) NOT NULL DEFAULT 0 CHECK (agreed_fee >= 0),
  ADD COLUMN IF NOT EXISTS discount numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  ADD COLUMN IF NOT EXISTS amount_paid numeric(10,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','partial','paid')),
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS opening_offer_applied boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS pricing_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  config jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO pricing_settings(id, config) VALUES (true, '{
  "currency":"EGP",
  "residentialMain":{"min":100,"max":200},
  "additionalUnit":{"min":200,"max":350},
  "multiUnit":{"min":350,"max":700,"minUnits":2,"maxUnits":5},
  "settlement":{"min":300,"max":500},
  "openingOffer":{"enabled":true,"min":100,"max":150,"limit":20}
}'::jsonb) ON CONFLICT(id) DO NOTHING;
CREATE INDEX IF NOT EXISTS service_orders_payment_status_idx ON service_orders(payment_status) WHERE archived_at IS NULL;
INSERT INTO schema_migrations(version) VALUES ('002_pricing_and_payments') ON CONFLICT(version) DO NOTHING;
COMMIT;