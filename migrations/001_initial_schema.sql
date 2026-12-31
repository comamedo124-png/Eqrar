BEGIN;
CREATE TABLE IF NOT EXISTS service_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reference_code text NOT NULL UNIQUE,
 customer_ciphertext text NOT NULL,
 service_type text NOT NULL,
 governorate text NOT NULL,
 city text NOT NULL,
 status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','waiting_documents','in_progress','completed','cancelled')),
 workflow_steps boolean[] NOT NULL DEFAULT ARRAY[false,false,false,false,false],
 official_reference text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 archived_at timestamptz
);
CREATE INDEX IF NOT EXISTS service_orders_created_at_idx ON service_orders(created_at DESC) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS service_orders_status_idx ON service_orders(status) WHERE archived_at IS NULL;
CREATE TABLE IF NOT EXISTS order_audit_log (
 id bigserial PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES service_orders(id),
 actor text NOT NULL,
 action text NOT NULL,
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_audit_log_order_idx ON order_audit_log(order_id,created_at DESC);
CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO schema_migrations(version) VALUES ('001_initial_schema') ON CONFLICT(version) DO NOTHING;
COMMIT;