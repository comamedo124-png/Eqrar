BEGIN;

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS unit_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS agreed_fee numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS amount_paid numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS opening_offer_applied boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_orders_unit_count_check') THEN
    ALTER TABLE service_orders ADD CONSTRAINT service_orders_unit_count_check CHECK (unit_count BETWEEN 1 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_orders_agreed_fee_check') THEN
    ALTER TABLE service_orders ADD CONSTRAINT service_orders_agreed_fee_check CHECK (agreed_fee >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_orders_discount_check') THEN
    ALTER TABLE service_orders ADD CONSTRAINT service_orders_discount_check CHECK (discount >= 0 AND discount <= agreed_fee);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_orders_amount_paid_check') THEN
    ALTER TABLE service_orders ADD CONSTRAINT service_orders_amount_paid_check CHECK (amount_paid >= 0 AND amount_paid <= agreed_fee - discount);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_orders_payment_status_check') THEN
    ALTER TABLE service_orders ADD CONSTRAINT service_orders_payment_status_check CHECK (payment_status IN ('unpaid','partial','paid'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS service_orders_payment_status_idx
  ON service_orders(payment_status) WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS pricing_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  config jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO pricing_settings(id, config)
VALUES (
  true,
  '{"currency":"EGP","residentialMain":{"min":100,"max":200},"additionalUnit":{"min":200,"max":350},"multiUnit":{"min":350,"max":700,"minUnits":2,"maxUnits":5},"settlement":{"min":300,"max":500},"openingOffer":{"min":100,"max":150,"limit":20,"enabled":true}}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO schema_migrations(version)
VALUES ('002_pricing_and_payments')
ON CONFLICT (version) DO NOTHING;

COMMIT;
