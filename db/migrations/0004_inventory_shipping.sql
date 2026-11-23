-- 0004_inventory_shipping: stock history, low-stock thresholds, courier shipments and label templates.
-- Applied by scripts/db-migrate.mjs inside a single transaction.

/* ------------------------------------------------------------------ */
/* Settings: store-wide low-stock threshold and the barcode label design */
/* ------------------------------------------------------------------ */

ALTER TABLE settings ADD COLUMN low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (low_stock_threshold BETWEEN 0 AND 100000);
ALTER TABLE settings ADD COLUMN label_template jsonb;

-- Per-variant override of the store-wide threshold (NULL = use the store setting).
ALTER TABLE product_variants ADD COLUMN low_stock_threshold integer CHECK (low_stock_threshold IS NULL OR low_stock_threshold BETWEEN 0 AND 100000);

/* ------------------------------------------------------------------ */
/* Stock movements: one row per change of product_variants.quantity     */
/* ------------------------------------------------------------------ */

-- Written ONLY by the trigger below, so every path that changes stock (checkout, order status changes, product
-- edits, inventory adjustments, scripts) is recorded. A writer describes its change for the trigger with
-- transaction-local settings (see src/server/inventory/stock-context.ts):
--   sutora.stock_reason     e.g. 'sale', 'restock' (default 'initial' for a new variant, 'adjustment' otherwise)
--   sutora.stock_reference  e.g. the invoice id
--   sutora.stock_note       free text
--   sutora.stock_admin      admin uuid
CREATE TABLE stock_movements (
  id bigserial PRIMARY KEY,
  variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  sku text NOT NULL,                     -- snapshot: survives variant deletes
  change integer NOT NULL,               -- + in, - out
  quantity_before integer NOT NULL,
  quantity_after integer NOT NULL,
  reason text NOT NULL,
  reference text,
  note text,
  admin_id uuid REFERENCES admins(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_variant_idx ON stock_movements (variant_id, id DESC);
CREATE INDEX stock_movements_created_idx ON stock_movements (created_at DESC, id DESC);
CREATE INDEX stock_movements_sku_idx ON stock_movements (lower(sku));

CREATE FUNCTION log_stock_movement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  before_qty integer := CASE WHEN TG_OP = 'INSERT' THEN 0 ELSE OLD.quantity END;
  admin_setting text := NULLIF(current_setting('sutora.stock_admin', true), '');
BEGIN
  -- Untracked variants (made to order) have no stock to log.
  IF NOT NEW.is_inventory THEN RETURN NEW; END IF;
  IF NEW.quantity = before_qty THEN RETURN NEW; END IF;

  INSERT INTO stock_movements (variant_id, product_id, sku, change, quantity_before, quantity_after, reason, reference, note, admin_id)
  VALUES (
    NEW.id, NEW.product_id, NEW.sku, NEW.quantity - before_qty, before_qty, NEW.quantity,
    COALESCE(NULLIF(current_setting('sutora.stock_reason', true), ''), CASE WHEN TG_OP = 'INSERT' THEN 'initial' ELSE 'adjustment' END),
    NULLIF(current_setting('sutora.stock_reference', true), ''),
    NULLIF(current_setting('sutora.stock_note', true), ''),
    CASE WHEN admin_setting ~* '^[0-9a-f-]{36}$' AND EXISTS (SELECT 1 FROM admins WHERE id = admin_setting::uuid) THEN admin_setting::uuid END
  );
  RETURN NEW;
END $$;

CREATE TRIGGER product_variants_stock_log
  AFTER INSERT OR UPDATE OF quantity, is_inventory ON product_variants
  FOR EACH ROW EXECUTE FUNCTION log_stock_movement();

-- Opening balance for the stock that exists before this migration.
INSERT INTO stock_movements (variant_id, product_id, sku, change, quantity_before, quantity_after, reason, note)
SELECT id, product_id, sku, quantity, 0, quantity, 'initial', 'Opening balance'
  FROM product_variants WHERE is_inventory AND quantity > 0;

/* ------------------------------------------------------------------ */
/* Courier shipments (Steadfast, Pathao, RedX, or a manual courier)     */
/* ------------------------------------------------------------------ */

CREATE TABLE shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  courier text NOT NULL CHECK (courier IN ('steadfast', 'pathao', 'redx', 'manual')),
  courier_name text,                     -- display name for a manual courier (e.g. 'Sundarban Courier')
  consignment_id text,
  tracking_code text,
  tracking_url text,
  merchant_ref text NOT NULL,            -- the invoice/merchant order id sent to the courier (unique per booking)
  -- Normalised status (see src/server/couriers/status.ts); `courier_status` keeps the courier's own wording.
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_transit', 'on_hold', 'delivered', 'partial_delivered', 'returned', 'cancelled', 'unknown')),
  courier_status text,
  cod_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (cod_amount >= 0),
  delivery_fee numeric(12,2),
  weight_kg numeric(6,2),
  note text,
  is_active boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  last_error text,
  created_by uuid REFERENCES admins(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- An order has at most one live shipment; cancelling it (is_active = false) allows a new booking.
CREATE UNIQUE INDEX shipments_one_active_per_order ON shipments (order_id) WHERE is_active;
CREATE INDEX shipments_order_idx ON shipments (order_id, created_at DESC);
CREATE INDEX shipments_consignment_idx ON shipments (courier, consignment_id);
CREATE INDEX shipments_tracking_idx ON shipments (courier, tracking_code);
CREATE INDEX shipments_merchant_ref_idx ON shipments (courier, merchant_ref);
CREATE INDEX shipments_created_idx ON shipments (created_at DESC);
CREATE INDEX shipments_open_idx ON shipments (last_synced_at NULLS FIRST)
  WHERE is_active AND status NOT IN ('delivered', 'partial_delivered', 'returned', 'cancelled');

CREATE TABLE shipment_events (
  id bigserial PRIMARY KEY,
  shipment_id uuid NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  status text NOT NULL,
  courier_status text,
  message text,
  source text NOT NULL CHECK (source IN ('booking', 'sync', 'webhook', 'admin')),
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shipment_events_shipment_idx ON shipment_events (shipment_id, id);

-- OAuth tokens of couriers that issue them (Pathao), shared by every server instance.
CREATE TABLE courier_tokens (
  courier text PRIMARY KEY,
  access_token text NOT NULL,
  refresh_token text,
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
