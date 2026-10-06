-- 0001_init: core schema for the Sutora store (admins, catalogue, settings, pages, customers, orders, media).
-- Applied by scripts/db-migrate.mjs inside a single transaction.

CREATE OR REPLACE FUNCTION iso(ts timestamptz) RETURNS text LANGUAGE sql IMMUTABLE AS
$$ SELECT to_char(ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

CREATE TABLE admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  name text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX admins_email_key ON admins (lower(email));

CREATE TABLE admin_refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoke_reason text,               -- 'rotated' | 'logout' | 'password' | 'reuse'
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_refresh_tokens_admin_idx ON admin_refresh_tokens (admin_id);

CREATE TABLE categories (
  id serial PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL,
  image text,
  parent_id integer REFERENCES categories(id) ON DELETE SET NULL,
  header_category boolean NOT NULL DEFAULT false,
  header_serial integer,
  feature_category boolean NOT NULL DEFAULT false,
  feature_serial integer,
  campaigns text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_slug_key ON categories (lower(slug));

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  category_id integer NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  thumbnail_image text,
  gallery_images text[] NOT NULL DEFAULT '{}',
  short_description text,
  description text,
  is_attributes boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sold_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX products_slug_key ON products (lower(slug));
CREATE INDEX products_category_idx ON products (category_id);
CREATE INDEX products_created_idx ON products (created_at DESC);

CREATE TABLE attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX attributes_name_key ON attributes (lower(name));

CREATE TABLE attribute_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attribute_id uuid NOT NULL REFERENCES attributes(id) ON DELETE CASCADE,
  value text NOT NULL,
  slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX attribute_values_key ON attribute_values (attribute_id, lower(value));

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku text NOT NULL,
  price numeric(12,2) NOT NULL CHECK (price >= 0),                 -- regular / compare-at price
  discount_type text NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed','percentage')),
  discount_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  sale_price numeric(12,2) NOT NULL CHECK (sale_price >= 0),       -- selling price (derived on write)
  is_inventory boolean NOT NULL DEFAULT true,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  image text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX product_variants_sku_key ON product_variants (lower(sku));
CREATE INDEX product_variants_product_idx ON product_variants (product_id);

CREATE TABLE product_variant_attributes (
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  attribute_id uuid NOT NULL REFERENCES attributes(id) ON DELETE RESTRICT,
  attribute_value_id uuid NOT NULL REFERENCES attribute_values(id) ON DELETE RESTRICT,
  PRIMARY KEY (variant_id, attribute_id)
);
CREATE INDEX pva_value_idx ON product_variant_attributes (attribute_value_id);

CREATE TABLE settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  logo text,
  sliders jsonb,
  phone text,
  email text,
  address text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  details text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE,
  name text,
  address text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE order_serial_seq START 1001;
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  serial_id integer NOT NULL UNIQUE DEFAULT nextval('order_serial_seq'),
  invoice_id text NOT NULL UNIQUE,                                   -- 'SUT' || serial_id
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  order_name text NOT NULL,
  order_phone text NOT NULL,
  order_address text NOT NULL,
  order_area text CHECK (order_area IN ('INSIDE','OUTSIDE')),
  payment_method text NOT NULL DEFAULT 'CASH',
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending','paid','failed','refunded','partially_refunded')),
  order_status text NOT NULL DEFAULT 'pending'
    CHECK (order_status IN ('pending','on_hold','confirmed','processing','shipped','delivered','cancelled','returned','completed')),
  subtotal_amount numeric(12,2) NOT NULL,
  shipping_charge numeric(12,2) NOT NULL,
  total_amount numeric(12,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER SEQUENCE order_serial_seq OWNED BY orders.serial_id;
CREATE INDEX orders_created_idx ON orders (created_at DESC);
CREATE INDEX orders_status_idx ON orders (order_status);
CREATE INDEX orders_phone_idx ON orders (order_phone);
CREATE INDEX orders_customer_idx ON orders (customer_id);

CREATE TABLE order_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  product_variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  product_name text NOT NULL,          -- snapshot (orders survive product edits/deletes)
  product_slug text NOT NULL,
  product_image text,
  variant_sku text,
  variant_image text,
  variant_attributes jsonb NOT NULL DEFAULT '[]'::jsonb,   -- [{ "name": "Colour", "value": "Ruby" }]
  quantity integer NOT NULL CHECK (quantity > 0),
  price numeric(12,2) NOT NULL,        -- regular unit price at order time
  sale_price numeric(12,2) NOT NULL,   -- charged unit price at order time
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_products_order_idx ON order_products (order_id);
CREATE INDEX order_products_product_idx ON order_products (product_id);

CREATE TABLE media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path text NOT NULL UNIQUE,           -- e.g. 'products/merino-ruby_9f3a1c2b.webp'
  folder text NOT NULL,
  original_name text,
  content_type text NOT NULL,
  size integer NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
