-- ============================================================================
-- 1. CATEGORIES  T ABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(50) PRIMARY KEY,
  slug VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  tagline TEXT,
  image TEXT NOT NULL,
  description TEXT,
  aspect_ratio VARCHAR(20) DEFAULT 'tall',
  featured BOOLEAN DEFAULT false,
  -- Store Pages feature: where this collection's image/card links to.
  -- NULL = standard collection page; a landing-page slug = that custom page.
  -- Backfilled by scripts/migrate-store-pages.mjs (ADD COLUMN IF NOT EXISTS).
  target_page VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 2. PRODUCTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  category_id VARCHAR(50) REFERENCES categories(id) ON DELETE SET NULL,
  category_slug VARCHAR(100) NOT NULL,
  category_label VARCHAR(100) NOT NULL,
  price NUMERIC(12, 2) NOT NULL,
  original_price NUMERIC(12, 2),
  description TEXT NOT NULL,
  tag VARCHAR(50) DEFAULT 'NEW',
  images TEXT[] NOT NULL DEFAULT '{}',
  colors JSONB NOT NULL DEFAULT '[]'::jsonb,
  sizes TEXT[] NOT NULL DEFAULT '{}',
  composition TEXT[] DEFAULT '{}',
  care_instructions TEXT[] DEFAULT '{}',
  details TEXT[] DEFAULT '{}',
  featured BOOLEAN DEFAULT false,
  in_stock BOOLEAN DEFAULT true,
  stock_count INTEGER NOT NULL DEFAULT 0 CHECK (stock_count >= 0),
  -- Admin-only logistics weight (kg). NOT shown on the storefront; carried on
  -- orders and sent to the courier (PostEx) + packing slip.
  weight NUMERIC(10, 3) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 2.1 PRODUCT IMAGES TABLE (Relational Multi-Image Storage)
-- ============================================================================
CREATE TABLE IF NOT EXISTS product_images (
  id VARCHAR(100) PRIMARY KEY,
  product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  storage_path TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images(product_id);
CREATE INDEX IF NOT EXISTS idx_product_images_sort_order ON product_images(product_id, sort_order);

-- ============================================================================
-- 3. USERS / CLIENTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT, -- Nullable for Google-only users
  role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  reset_token VARCHAR(100),
  reset_token_expiry BIGINT,
  wipe_pass_hash TEXT,
  wipe_reset_otp TEXT,
  wipe_reset_otp_expiry BIGINT,
  auth_provider VARCHAR(20) NOT NULL DEFAULT 'email' CHECK (auth_provider IN ('email', 'google')),
  password_set_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 4. ORDERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(50) PRIMARY KEY,
  order_number VARCHAR(50) UNIQUE NOT NULL,
  user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  subtotal NUMERIC(12, 2) NOT NULL,
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  shipping NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total NUMERIC(12, 2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'CONFIRMED'
    CHECK (status IN (
      'PENDING', 'CONFIRMED', 'PROCESSING', 'PREPARING',
      'VERIFYING_PAYMENT', 'AWAITING_PAYMENT_VERIFICATION', 'VERIFIED',
      'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED',
      'RETURN_REQUESTED', 'RETURNED', 'REFUNDED'
    )),
  payment_status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
    CHECK (payment_status IN (
      'PENDING', 'PAID', 'UNPAID', 'PENDING_VERIFICATION', 'FAILED', 'REFUNDED'
    )),
  payment_method VARCHAR(20) NOT NULL DEFAULT 'cod'
    CHECK (payment_method IN ('cod', 'bank_transfer')),
  payment_details JSONB,
  order_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  payment_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  email_logs JSONB NOT NULL DEFAULT '[]'::jsonb,
  sheets_sync JSONB,
  shipping_address JSONB NOT NULL,
  notes TEXT,
  -- PostEx logistics integration (server-side booking + scheduled sync):
  -- tracking / status / timestamps / COD settlement state / CPR / errors.
  postex_tracking_number VARCHAR(100),
  postex_status VARCHAR(50),
  postex_booked_at TIMESTAMPTZ,
  last_postex_sync TIMESTAMPTZ,
  postex_payment_status VARCHAR(30),
  postex_settled_at TIMESTAMPTZ,
  postex_cpr VARCHAR(100),
  postex_settlement JSONB,
  -- PostEx-reported charges for THIS order (fee/tax/reversal as actually
  -- reported by the courier; absent = not yet billed -> UI shows Pending).
  postex_fees JSONB,
  postex_error TEXT,
  -- Frozen delivery-charge ESTIMATE captured at booking time (set-once,
  -- NULL-guarded). Purely for the estimate-vs-actual comparison.
  postex_delivery_estimate JSONB,
  -- PostEx shipment lifecycle: "ACTIVE" (in-flight) | "CANCELLED".
  postex_shipment_state VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
    CHECK (postex_shipment_state IN ('ACTIVE', 'CANCELLED')),
  postex_shipment_cancelled_at TIMESTAMPTZ,
  -- Append-only PostEx booking history: every tracking number ever issued.
  postex_tracking_history JSONB NOT NULL DEFAULT '[]',
  -- -------------------------------------------------------------------------
  -- Financial reconciliation columns (Phase 4)
  -- -------------------------------------------------------------------------
  -- Advance amount verified against bank transfer proof (admin-set).
  verified_advance_amount NUMERIC(12, 2) NOT NULL DEFAULT 0
    CHECK (verified_advance_amount >= 0),
  -- Amount the courier should collect on delivery (COD only; generated).
  expected_cod_collectible NUMERIC(12, 2) GENERATED ALWAYS AS (
    CASE
      WHEN payment_method = 'cod' THEN GREATEST(0, total - verified_advance_amount)
      ELSE 0
    END
  ) STORED,
  -- Courier fee estimates vs actuals.
  estimated_courier_fee NUMERIC(12, 2),
  actual_courier_fee NUMERIC(12, 2),
  courier_fee_difference NUMERIC(12, 2) GENERATED ALWAYS AS (
    actual_courier_fee - estimated_courier_fee
  ) STORED,
  -- Net remittance received from PostEx after courier fees are deducted.
  net_remittance NUMERIC(12, 2),
  -- Remaining amount yet to be settled (generated).
  outstanding_balance NUMERIC(12, 2) GENERATED ALWAYS AS (
    CASE
      WHEN payment_method = 'cod' AND postex_payment_status = 'SETTLED'
      THEN GREATEST(0,
        total
        - verified_advance_amount
        - COALESCE(actual_courier_fee, estimated_courier_fee, 0)
        - COALESCE(verified_advance_amount, 0)
      )
      ELSE 0
    END
  ) STORED,
  -- Difference between expected and actual net remittance.
  financial_discrepancy NUMERIC(12, 2) GENERATED ALWAYS AS (
    CASE
      WHEN net_remittance IS NOT NULL AND net_remittance > 0
      THEN GREATEST(0,
        COALESCE(total - verified_advance_amount, 0)
        - COALESCE(actual_courier_fee, estimated_courier_fee, 0)
        - net_remittance
      )
      ELSE 0
    END
  ) STORED,
  -- Cost SHOPY incurs when a customer returns items (return shipping).
  refund_return_shipping_cost NUMERIC(12, 2) NOT NULL DEFAULT 0
    CHECK (refund_return_shipping_cost >= 0),
  -- Overall settlement lifecycle status.
  settlement_status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
    CHECK (settlement_status IN (
      'PENDING', 'PARTIAL', 'COMPLETED', 'DISCREPANT', 'MISSING', 'ADJUSTED'
    )),
  last_reconciliation_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 5. ORDER ITEMS (Relational line items with product price snapshots)
-- ============================================================================
CREATE TABLE IF NOT EXISTS order_items (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id VARCHAR(50) REFERENCES products(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  price NUMERIC(12, 2) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  size VARCHAR(50),
  color VARCHAR(50),
  image TEXT,
  -- Weight snapshot (kg) taken from the product at order time.
  weight NUMERIC(10, 3),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 5a. ORDER REFUNDS (actual, successful refund records)
-- ============================================================================
CREATE TABLE IF NOT EXISTS order_refunds (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'SUCCESS'
    CHECK (status IN ('SUCCESS', 'PENDING', 'FAILED')),
  reason VARCHAR(255),
  reference VARCHAR(100),
  changed_by VARCHAR(100),
  -- Linkage to customer-initiated refund requests (Phase 2).
  refund_request_id VARCHAR(50),   -- FK added after refund_requests is created
  processed_by VARCHAR(100),
  external_reference VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_order_refunds_reference
  ON order_refunds(reference)
  WHERE reference IS NOT NULL AND reference <> '';

-- ============================================================================
-- 5b. ADMIN ORDER READ STATE
-- ============================================================================
CREATE TABLE IF NOT EXISTS admin_order_reads (
  admin_user_id VARCHAR(50) NOT NULL,
  order_id      VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  read_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (admin_user_id, order_id)
);

-- ============================================================================
-- 5c. USER WISHLIST
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_wishlist (
  user_id    VARCHAR(50) NOT NULL,
  product_id VARCHAR(50) NOT NULL,
  added_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, product_id)
);

-- ============================================================================
-- 5d. SEARCH QUERIES (trending searches)
-- ============================================================================
CREATE TABLE IF NOT EXISTS search_queries (
  query            TEXT PRIMARY KEY,
  count            INTEGER NOT NULL DEFAULT 1,
  last_searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. DISCOUNTS / PROMOTIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS discounts (
  id VARCHAR(50) PRIMARY KEY,
  code VARCHAR(50) UNIQUE NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('percentage', 'fixed')),
  value NUMERIC(12, 2) NOT NULL,
  min_order NUMERIC(12, 2) DEFAULT 0,
  usage_limit INTEGER,
  usage_count INTEGER DEFAULT 0,
  active BOOLEAN DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 7. REVIEWS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(50) PRIMARY KEY,
  product_id VARCHAR(50) REFERENCES products(id) ON DELETE CASCADE,
  user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  order_id VARCHAR(50) REFERENCES orders(id) ON DELETE SET NULL,
  order_item_id VARCHAR(50) REFERENCES order_items(id) ON DELETE SET NULL,
  product_name VARCHAR(255) NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_email VARCHAR(255) NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('approved', 'pending', 'rejected')),
  verified_purchase BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_reviews_user_product
  ON reviews(user_id, product_id)
  WHERE user_id IS NOT NULL AND product_id IS NOT NULL;

-- ============================================================================
-- 8. STORE SETTINGS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS store_settings (
  id VARCHAR(50) PRIMARY KEY,
  store_name VARCHAR(150) NOT NULL DEFAULT 'SHOPY Atelier',
  support_email VARCHAR(255) NOT NULL DEFAULT 'shopy.support@gmail.com',
  currency VARCHAR(10) NOT NULL DEFAULT 'PKR',
  currency_symbol VARCHAR(10) NOT NULL DEFAULT 'Rs.',
  free_shipping_threshold NUMERIC(12, 2) DEFAULT 0,
  flat_shipping_rate NUMERIC(12, 2) DEFAULT 0,
  tax_percentage NUMERIC(5, 2) DEFAULT 0,
  order_notifications BOOLEAN DEFAULT true,
  inventory_alert_threshold INTEGER DEFAULT 5,
  -- PostEx midnight auto-book: when true, the nightly cron books all
  -- eligible (VERIFIED, payment-eligible, un-booked) orders in PostEx.
  postex_midnight_auto_book BOOLEAN NOT NULL DEFAULT false,
  cod_enabled BOOLEAN NOT NULL DEFAULT true,
  bank_transfer_enabled BOOLEAN NOT NULL DEFAULT true,
  -- Bank & Online Payment Configuration
  bank_account_holder VARCHAR(255) DEFAULT 'SHOPY Retail Private Limited',
  bank_account_title VARCHAR(255) DEFAULT 'SHOPY Main Operations',
  bank_name VARCHAR(255) DEFAULT 'Meezan Bank Limited',
  bank_account_number VARCHAR(100) DEFAULT '01020304050607',
  bank_iban VARCHAR(100) DEFAULT 'PK12MEZN0001020304050607',
  bank_raast_id VARCHAR(100) DEFAULT '03001234567',
  bank_payment_contact VARCHAR(100) DEFAULT '+92 300 1234567',
  bank_payment_instructions TEXT DEFAULT 'Please transfer the exact total order amount to the bank account above and share screenshot on WhatsApp with your Order ID for instant payment verification.',
  -- Bank Transfer payment-proof notification recipient.
  bank_transfer_proof_email VARCHAR(255) DEFAULT '',
  whatsapp_support_number VARCHAR(30) DEFAULT '+92 300 1234567',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 9. NEWSLETTER SUBSCRIBERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  email VARCHAR(255) PRIMARY KEY,
  subscribed_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 10. INQUIRIES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS inquiries (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  phone_encrypted TEXT,
  phone_last4 VARCHAR(4),
  status VARCHAR(20) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_progress', 'resolved', 'archived')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS phone_encrypted TEXT;
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS phone_last4 VARCHAR(4);
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'new'
  CHECK (status IN ('new', 'in_progress', 'resolved', 'archived'));
CREATE INDEX IF NOT EXISTS idx_inquiries_email ON inquiries(LOWER(email));

-- ============================================================================
-- 10.5 COD BLOCKLIST TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS blocked_users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blocked_users_email ON blocked_users(LOWER(email));

-- ============================================================================
-- 11. NAVIGATION ITEMS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS navigation_items (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  href VARCHAR(255) NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  category_slug VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 12. HOMEPAGE CONFIGURATION TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS homepage_config (
  id VARCHAR(50) PRIMARY KEY,
  hero_title VARCHAR(255) NOT NULL DEFAULT 'ARCHITECTURAL ELEGANCE',
  hero_subtitle VARCHAR(255) NOT NULL DEFAULT 'EDITION 01 • AUTUMN / WINTER 2026',
  hero_image TEXT NOT NULL DEFAULT '/hero-beige-male.jpg',
  hero_cta_text VARCHAR(100) NOT NULL DEFAULT 'Explore Collection',
  hero_cta_link VARCHAR(255) NOT NULL DEFAULT '/products',
  featured_title VARCHAR(255) NOT NULL DEFAULT 'Featured Essentials',
  featured_subtitle VARCHAR(255) NOT NULL DEFAULT 'SELECTION OF THE SEASON',
  editorial_tag VARCHAR(100) NOT NULL DEFAULT 'EDITORIAL CAMPAIGN',
  editorial_title VARCHAR(255) NOT NULL DEFAULT 'Permanence in Form & Texture',
  editorial_quote TEXT NOT NULL DEFAULT 'We reject the cycle of seasonal excess. Each silhouette is engineered with tactile permanence, heavyweight organic knits, and architectural draping.',
  editorial_image_1 TEXT NOT NULL DEFAULT 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&q=80&w=1000',
  editorial_image_2 TEXT NOT NULL DEFAULT 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=1000',
  newsletter_title VARCHAR(255) NOT NULL DEFAULT 'Join The Maison Gazette',
  newsletter_subtitle VARCHAR(255) NOT NULL DEFAULT 'Receive private vernissage previews, seasonal lookbooks, and invitation-only atelier dispatches.',
  hero_text_color VARCHAR(20) NOT NULL DEFAULT '#FFFFFF',
  hero_image_fit VARCHAR(20) NOT NULL DEFAULT 'cover',
  hero_image_position VARCHAR(100) NOT NULL DEFAULT 'center',
  hero_mobile_image TEXT NOT NULL DEFAULT '',
  -- Store Pages feature: editable "Collections" section title.
  collections_title VARCHAR(100) NOT NULL DEFAULT 'Collections',
  -- Hero Carousel feature fields.
  hero_collection_label VARCHAR(255) NOT NULL DEFAULT '',
  hero_headline_line1 VARCHAR(255) NOT NULL DEFAULT 'The',
  hero_headline_line2 VARCHAR(255) NOT NULL DEFAULT 'Praeludium Chronograph',
  hero_description TEXT NOT NULL DEFAULT '',
  hero_primary_btn_text VARCHAR(100) NOT NULL DEFAULT 'See Collection',
  hero_primary_btn_link VARCHAR(255) NOT NULL DEFAULT '/products',
  hero_secondary_btn_text VARCHAR(100) NOT NULL DEFAULT 'Explore',
  hero_secondary_btn_link VARCHAR(255) NOT NULL DEFAULT '/collections',
  hero_images JSONB NOT NULL DEFAULT '[]',
  hero_default_image INTEGER NOT NULL DEFAULT 0,
  hero_show_buttons BOOLEAN NOT NULL DEFAULT true,
  hero_show_carousel BOOLEAN NOT NULL DEFAULT true,
  hero_show_counter BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 13. LANDING PAGES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS landing_pages (
  id VARCHAR(50) PRIMARY KEY,
  slug VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  body TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 14. MEDIA ASSETS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS media_assets (
  id VARCHAR(50) PRIMARY KEY,
  filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT NOT NULL,
  data BYTEA,
  storage_path TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 15. USER CARTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_carts (
  user_id VARCHAR(50) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 16. SESSION REVOCATIONS (JWT invalidation)
-- ============================================================================
CREATE TABLE IF NOT EXISTS session_revocations (
  id VARCHAR(50) PRIMARY KEY,           -- token identifier (jti or hash)
  user_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(50) NOT NULL DEFAULT 'logout',
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_session_revocations_user ON session_revocations(user_id);
CREATE INDEX IF NOT EXISTS idx_session_revocations_revoked_at ON session_revocations(revoked_at);

-- ============================================================================
-- 17. ENTERPRISE / INTERNAL AUDIT TABLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS product_change_audit (
  id VARCHAR(50) PRIMARY KEY,
  product_id VARCHAR(50) REFERENCES products(id) ON DELETE SET NULL,
  actor_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(40) NOT NULL,
  changes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id VARCHAR(50) PRIMARY KEY,
  product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  actor_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  order_id VARCHAR(50) REFERENCES orders(id) ON DELETE SET NULL,
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
  reason VARCHAR(50) NOT NULL,
  reference VARCHAR(100),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_suppressions (
  email VARCHAR(255) PRIMARY KEY,
  reason VARCHAR(50) NOT NULL,
  source VARCHAR(50) NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS automation_deliveries (
  id VARCHAR(50) PRIMARY KEY,
  event_key VARCHAR(150) UNIQUE NOT NULL,
  recipient_email VARCHAR(255) NOT NULL,
  template_key VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'SUPPRESSED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS abandoned_checkouts (
  id VARCHAR(50) PRIMARY KEY,
  recovery_token_hash VARCHAR(128) UNIQUE NOT NULL,
  user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  email VARCHAR(255),
  cart_snapshot JSONB NOT NULL,
  consent BOOLEAN NOT NULL DEFAULT false,
  status VARCHAR(20) NOT NULL DEFAULT 'ELIGIBLE'
    CHECK (status IN ('ELIGIBLE', 'REMINDER_SENT', 'RECOVERED', 'EXPIRED', 'SUPPRESSED')),
  reminder_count INTEGER NOT NULL DEFAULT 0 CHECK (reminder_count >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  recovered_order_id VARCHAR(50) REFERENCES orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales_channels (
  id VARCHAR(50) PRIMARY KEY,
  channel_key VARCHAR(50) UNIQUE NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT false,
  credentials_configured BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS channel_product_mappings (
  channel_id VARCHAR(50) NOT NULL REFERENCES sales_channels(id) ON DELETE CASCADE,
  product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  external_product_id VARCHAR(255) NOT NULL,
  external_variant_id VARCHAR(255),
  last_synced_at TIMESTAMPTZ,
  sync_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (sync_status IN ('PENDING', 'SYNCED', 'CONFLICT', 'FAILED')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (channel_id, product_id)
);

CREATE TABLE IF NOT EXISTS channel_sync_runs (
  id VARCHAR(50) PRIMARY KEY,
  channel_id VARCHAR(50) NOT NULL REFERENCES sales_channels(id) ON DELETE CASCADE,
  direction VARCHAR(20) NOT NULL CHECK (direction IN ('PUBLISH', 'IMPORT', 'RECONCILE')),
  status VARCHAR(20) NOT NULL CHECK (status IN ('RUNNING', 'SUCCEEDED', 'FAILED')),
  records_processed INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- ============================================================================
-- 18. INVENTORY MANAGEMENT (Phase 1)
-- ============================================================================

-- Return items: individual line-item return tracking
CREATE TABLE IF NOT EXISTS return_items (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_item_id VARCHAR(50) REFERENCES order_items(id) ON DELETE SET NULL,
  product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  condition VARCHAR(20) NOT NULL DEFAULT 'new'
    CHECK (condition IN ('new', 'damaged', 'non_resellable')),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'RESTOCKED', 'DISPOSED')),
  reason TEXT,
  notes TEXT,
  actor_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  inspected_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Return requests: customer-initiated return/exchange/refund requests
CREATE TABLE IF NOT EXISTS return_requests (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED')),
  request_type VARCHAR(20) NOT NULL DEFAULT 'RETURN'
    CHECK (request_type IN ('RETURN', 'EXCHANGE', 'REFUND')),
  reason VARCHAR(100),
  notes TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  refund_amount NUMERIC(12, 2),
  admin_notes TEXT,
  admin_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  requested_at TIMESTAMPTZ DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  shipping_info JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Admin manual stock adjustments
CREATE TABLE IF NOT EXISTS inventory_adjustments (
  id VARCHAR(50) PRIMARY KEY,
  product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  actor_user_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE SET NULL,
  reason VARCHAR(50) NOT NULL
    CHECK (reason IN (
      'MANUFACTURER_ADJUSTMENT', 'DAMAGE', 'LOSS', 'PHYSICAL_COUNT',
      'EXCESS', 'SHORTAGE', 'RETURN_RESTOCK', 'MANUAL_CORRECTION'
    )),
  quantity_change INTEGER NOT NULL,
  previous_quantity INTEGER NOT NULL,
  new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 19. PAYMENTS, VERIFICATION & REFUNDS (Phase 2)
-- ============================================================================

-- Customer-initiated refund requests
CREATE TABLE IF NOT EXISTS refund_requests (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  customer_email VARCHAR(255) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  type VARCHAR(20) NOT NULL DEFAULT 'PARTIAL'
    CHECK (type IN ('FULL', 'PARTIAL')),
  reason VARCHAR(255) NOT NULL,
  notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN (
      'PENDING', 'APPROVED', 'REJECTED', 'PROCESSING',
      'COMPLETED', 'FAILED', 'CANCELLED'
    )),
  refund_method VARCHAR(30) NOT NULL DEFAULT 'original_payment'
    CHECK (refund_method IN ('original_payment', 'bank_transfer', 'store_credit')),
  admin_notes TEXT,
  admin_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  idempotency_key VARCHAR(100) UNIQUE,
  requested_at TIMESTAMPTZ DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Now add the FK from order_refunds -> refund_requests
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_order_refunds_refund_request'
      AND conrelid = 'order_refunds'::regclass
  ) THEN
    ALTER TABLE order_refunds
      ADD CONSTRAINT fk_order_refunds_refund_request
      FOREIGN KEY (refund_request_id) REFERENCES refund_requests(id) ON DELETE SET NULL;
  END IF;
END;
$$;

-- Complete audit trail for payment verification actions
CREATE TABLE IF NOT EXISTS payment_verification_history (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  action VARCHAR(30) NOT NULL
    CHECK (action IN (
      'PROOF_SUBMITTED', 'PROOF_REJECTED', 'PROOF_RESUBMITTED',
      'APPROVED', 'REJECTED', 'MANUAL_VERIFIED', 'POSTEX_SETTLEMENT'
    )),
  previous_payment_status VARCHAR(30),
  new_payment_status VARCHAR(30),
  actor_type VARCHAR(20) NOT NULL
    CHECK (actor_type IN ('CUSTOMER', 'ADMIN', 'SYSTEM', 'POSTEX')),
  actor_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  actor_name VARCHAR(150),
  transaction_ref VARCHAR(100),
  proof_storage_bucket VARCHAR(100),
  proof_storage_path VARCHAR(255),
  reason TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Safe retry protection across payment operations
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key VARCHAR(100) PRIMARY KEY,
  operation VARCHAR(50) NOT NULL,
  resource_type VARCHAR(50) NOT NULL,
  resource_id VARCHAR(50) NOT NULL,
  response JSONB,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

-- Detailed audit of refund processing steps
CREATE TABLE IF NOT EXISTS refund_processing_log (
  id VARCHAR(50) PRIMARY KEY,
  refund_id VARCHAR(50) NOT NULL REFERENCES order_refunds(id) ON DELETE CASCADE,
  refund_request_id VARCHAR(50) REFERENCES refund_requests(id) ON DELETE SET NULL,
  action VARCHAR(30) NOT NULL
    CHECK (action IN (
      'INITIATED', 'BANK_TRANSFER_INITIATED', 'BANK_TRANSFER_COMPLETED',
      'BANK_TRANSFER_FAILED', 'MANUAL_CONFIRMED',
      'REVERSAL_INITIATED', 'REVERSAL_COMPLETED', 'REVERSAL_FAILED'
    )),
  amount NUMERIC(12, 2) NOT NULL,
  status VARCHAR(20) NOT NULL
    CHECK (status IN ('SUCCESS', 'FAILED', 'PENDING')),
  external_reference VARCHAR(100),
  error_message TEXT,
  actor_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  actor_name VARCHAR(150),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 20. FINANCIAL RECONCILIATION & SETTLEMENT AUDIT (Phase 4)
-- ============================================================================

-- Traceable financial events log
CREATE TABLE IF NOT EXISTS financial_audit_log (
  id VARCHAR(50) PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL
    CHECK (event_type IN (
      'COD_SETTLEMENT_RECEIVED', 'COD_SETTLEMENT_DISCREPANCY',
      'ADVANCE_PAYMENT_VERIFIED', 'COURIER_FEE_ACTUAL_REPORTED',
      'COURIER_FEE_ESTIMATE_FROZEN', 'REFUND_PROCESSED',
      'REFUND_RETURN_SHIPPING_RECORDED', 'RECONCILIATION_RUN',
      'MANUAL_ADJUSTMENT', 'SETTLEMENT_DUPLICATE_DETECTED',
      'BANK_PAYMENT_VERIFIED', 'POSTEX_SYNC_COMPLETED'
    )),
  event_data JSONB NOT NULL DEFAULT '{}',
  previous_values JSONB,
  new_values JSONB,
  actor_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  actor_type VARCHAR(20) NOT NULL DEFAULT 'system'
    CHECK (actor_type IN ('system', 'admin', 'postex_sync', 'customer')),
  idempotency_key VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Products
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_slug);
CREATE INDEX IF NOT EXISTS idx_products_featured ON products(featured);
CREATE INDEX IF NOT EXISTS idx_products_cat_created ON products(category_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_feat_created ON products(featured, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_stock ON products(in_stock, stock_count);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON products(created_at DESC);

-- Orders
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders(payment_status);
-- PostEx: exactly one active booking per tracking number.
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_postex_tracking ON orders(postex_tracking_number)
  WHERE postex_tracking_number IS NOT NULL AND postex_tracking_number <> '';
CREATE INDEX IF NOT EXISTS idx_orders_postex_sync ON orders(last_postex_sync);
CREATE INDEX IF NOT EXISTS idx_orders_shipping_email ON orders USING btree (LOWER(shipping_address->>'email'));
-- Financial reconciliation
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_unique_cpr_settlement
  ON orders(postex_cpr)
  WHERE postex_cpr IS NOT NULL AND postex_cpr <> '' AND postex_payment_status = 'SETTLED';
CREATE INDEX IF NOT EXISTS idx_orders_settlement_status ON orders(settlement_status);
CREATE INDEX IF NOT EXISTS idx_orders_verified_advance ON orders(verified_advance_amount)
  WHERE payment_method = 'bank_transfer' AND verified_advance_amount > 0;
CREATE INDEX IF NOT EXISTS idx_orders_financial_discrepancy ON orders(financial_discrepancy)
  WHERE financial_discrepancy > 0;

-- Order items
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);

-- Users & auth
CREATE INDEX IF NOT EXISTS idx_users_email ON users(LOWER(email));

-- Discounts
CREATE INDEX IF NOT EXISTS idx_discounts_code ON discounts(UPPER(code));
CREATE INDEX IF NOT EXISTS idx_discounts_active ON discounts(active);

-- Reviews
CREATE INDEX IF NOT EXISTS idx_reviews_product_id ON reviews(product_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_order_id ON reviews(order_id);
CREATE INDEX IF NOT EXISTS idx_reviews_prod_status ON reviews(product_id, status);
CREATE INDEX IF NOT EXISTS idx_reviews_prod_status_created ON reviews(product_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_status_created ON reviews(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_user_prod ON reviews(user_id, product_id);

-- Categories & navigation
CREATE INDEX IF NOT EXISTS idx_categories_featured ON categories(featured);
CREATE INDEX IF NOT EXISTS idx_categories_target_page ON categories(target_page);
CREATE INDEX IF NOT EXISTS idx_navigation_active_order ON navigation_items(is_active, order_index ASC);

-- Enterprise / audit tables
CREATE INDEX IF NOT EXISTS idx_product_change_audit_product ON product_change_audit(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product ON inventory_movements(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_order ON inventory_movements(order_id);
CREATE INDEX IF NOT EXISTS idx_automation_deliveries_status ON automation_deliveries(status, created_at);
CREATE INDEX IF NOT EXISTS idx_abandoned_checkouts_eligible ON abandoned_checkouts(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_channel_sync_runs_channel ON channel_sync_runs(channel_id, started_at DESC);

-- Inventory management (Phase 1)
CREATE INDEX IF NOT EXISTS idx_return_requests_status ON return_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_order ON return_requests(order_id);
CREATE INDEX IF NOT EXISTS idx_return_requests_user ON return_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_return_items_status ON return_items(status);
CREATE INDEX IF NOT EXISTS idx_return_items_product ON return_items(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_adjustments_product ON inventory_adjustments(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_adjustments_actor ON inventory_adjustments(actor_user_id);

-- Payments & refunds (Phase 2)
CREATE INDEX IF NOT EXISTS idx_refund_requests_order ON refund_requests(order_id);
CREATE INDEX IF NOT EXISTS idx_refund_requests_user ON refund_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_refund_requests_status ON refund_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refund_requests_email ON refund_requests(LOWER(customer_email));
CREATE INDEX IF NOT EXISTS idx_refund_requests_idempotency ON refund_requests(idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_order_refunds_request ON order_refunds(refund_request_id);
CREATE INDEX IF NOT EXISTS idx_payment_verification_order ON payment_verification_history(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_verification_action ON payment_verification_history(action);
CREATE INDEX IF NOT EXISTS idx_idempotency_resource ON idempotency_keys(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_idempotency_expires ON idempotency_keys(expires_at);
CREATE INDEX IF NOT EXISTS idx_refund_processing_refund ON refund_processing_log(refund_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refund_processing_request ON refund_processing_log(refund_request_id);

-- Financial audit (Phase 4)
CREATE INDEX IF NOT EXISTS idx_financial_audit_order ON financial_audit_log(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_audit_type ON financial_audit_log(event_type);
CREATE INDEX IF NOT EXISTS idx_financial_audit_idempotency ON financial_audit_log(idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_financial_audit_actor ON financial_audit_log(actor_user_id);

-- ============================================================================
-- STORED FUNCTION: log_financial_audit
-- Logs a financial event with idempotency protection.
-- ============================================================================
CREATE OR REPLACE FUNCTION log_financial_audit(
  p_order_id VARCHAR(50),
  p_event_type VARCHAR(50),
  p_event_data JSONB DEFAULT '{}',
  p_previous_values JSONB DEFAULT NULL,
  p_new_values JSONB DEFAULT NULL,
  p_actor_user_id VARCHAR(50) DEFAULT NULL,
  p_actor_type VARCHAR(20) DEFAULT 'system',
  p_idempotency_key VARCHAR(100) DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
  -- Idempotency check: if key already recorded, skip silently.
  IF p_idempotency_key IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM financial_audit_log WHERE idempotency_key = p_idempotency_key
    ) THEN
      RETURN;
    END IF;
  END IF;

  INSERT INTO financial_audit_log (
    id, order_id, event_type, event_data, previous_values, new_values,
    actor_user_id, actor_type, idempotency_key
  ) VALUES (
    'fa_' || EXTRACT(EPOCH FROM NOW())::BIGINT || '_'
      || MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT)::VARCHAR(8),
    p_order_id, p_event_type, p_event_data, p_previous_values, p_new_values,
    p_actor_user_id, p_actor_type, p_idempotency_key
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute only to the application role; revoke from PUBLIC.
REVOKE ALL ON FUNCTION log_financial_audit(
  VARCHAR(50), VARCHAR(50), JSONB, JSONB, JSONB, VARCHAR(50), VARCHAR(20), VARCHAR(100)
) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'shopy_app') THEN
    GRANT EXECUTE ON FUNCTION log_financial_audit(
      VARCHAR(50), VARCHAR(50), JSONB, JSONB, JSONB, VARCHAR(50), VARCHAR(20), VARCHAR(100)
    ) TO shopy_app;
  END IF;
END;
$$;
