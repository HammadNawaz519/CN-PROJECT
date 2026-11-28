-- ==============================================================================
-- SHOPY Docker Seed Data - ITU Computer Networks Lab
-- Populates Admin, Client, Categories, Products, and Inquiries with AES-256-GCM
-- ==============================================================================

-- 1. Users (Admin password: Admin@1234, Client password: User@1234)
INSERT INTO users (id, name, email, password_hash, role)
VALUES 
  ('usr_admin_001', 'Lead Atelier Administrator', 'admin@shopy.pk', '$2a$12$ZkWuV.9qVpYQYnB8Z8p9xe.O0Vq4y7hZ/pG9oWJ5S4Lqg9a6vG4Wp', 'admin'),
  ('usr_client_001', 'Hammad Nawaz (Demo Client)', 'user@shopy.pk', '$2a$12$R9YkZp34b2rR5yU0m91jxe.O0Vq4y7hZ/pG9oWJ5S4Lqg9a6vG4Wp', 'user')
ON CONFLICT (email) DO NOTHING;

-- 2. Store Settings
INSERT INTO store_settings (id, store_name, support_email, currency, currency_symbol, free_shipping_threshold, flat_shipping_rate, cod_enabled, bank_transfer_enabled)
VALUES ('primary', 'SHOPY Atelier', 'concierge@shopy.pk', 'PKR', 'Rs.', 5000, 250, true, true)
ON CONFLICT (id) DO NOTHING;

-- 3. Categories
INSERT INTO categories (id, slug, name, tagline, image, description, featured)
VALUES
  ('cat_men', 'men', 'Men''s Collection', 'Tailored luxury menswear and refined silhouettes', 'https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=1000&q=80', 'Handcrafted jackets, luxury shirts, and sartorial menswear.', true),
  ('cat_women', 'women', 'Women''s Collection', 'Contemporary couture and effortless elegance', 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1000&q=80', 'Sophisticated dresses, tailored outerwear, and silk essentials.', true),
  ('cat_accessories', 'accessories', 'Leather & Accessories', 'Artisanal Italian leather goods and signature accents', 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1000&q=80', 'Top-grain leather belts, minimalist wallets, and scarves.', true),
  ('cat_footwear', 'footwear', 'Footwear', 'Hand-stitched leather oxfords and luxury loafers', 'https://images.unsplash.com/photo-1533867617858-e7b97e060509?auto=format&fit=crop&w=1000&q=80', 'Goodyear-welted dress shoes and casual footwear.', false)
ON CONFLICT (slug) DO NOTHING;

-- 4. Products
INSERT INTO products (id, name, slug, category_id, category_slug, category_label, price, original_price, description, tag, images, colors, sizes, featured, in_stock, stock_count)
VALUES
  ('prod_001', 'The Cashmere Peak-Lapel Blazer', 'cashmere-peak-lapel-blazer', 'cat_men', 'men', 'Men''s Collection', 18500, 22000, 'Woven from 100% Mongolian pure cashmere with structured shoulder pads, horn buttons, and full silk lining.', 'NEW', '{"https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1000&q=80"}', '[{"name":"Midnight Charcoal","hex":"#22252a"}]'::jsonb, '{"38R","40R","42R"}', true, true, 14),
  ('prod_002', 'Pure Mulberry Silk Trench Coat', 'pure-mulberry-silk-trench-coat', 'cat_women', 'women', 'Women''s Collection', 24900, 28500, 'Fluid silhouette trench crafted from high-density mulberry silk. Features storm flaps and belted waist.', 'FEATURED', '{"https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=1000&q=80"}', '[{"name":"Camel","hex":"#c19a6b"}]'::jsonb, '{"S","M","L"}', true, true, 8),
  ('prod_003', 'Heritage Grain Weekender Duffle', 'heritage-grain-weekender-duffle', 'cat_accessories', 'accessories', 'Leather & Accessories', 12800, 15000, 'Hand-burnished full-grain saddle leather travel bag with YKK Excella dual zippers.', 'BESTSELLER', '{"https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1000&q=80"}', '[{"name":"Cognac Brown","hex":"#6e3f22"}]'::jsonb, '{"One Size"}', true, true, 22),
  ('prod_004', 'Belgian Loafer in French Calfskin', 'belgian-loafer-french-calfskin', 'cat_footwear', 'footwear', 'Footwear', 14500, 16500, 'Classic apron-toe slip-on shoe with discreet bow detail. Hand-lasted in Portugal.', 'LIMITED', '{"https://images.unsplash.com/photo-1614252235316-8c857d38b5f4?auto=format&fit=crop&w=1000&q=80"}', '[{"name":"Espresso","hex":"#3b2f2f"}]'::jsonb, '{"41 EU","42 EU","43 EU"}', false, true, 10)
ON CONFLICT (slug) DO NOTHING;

-- 5. Inquiries (Form >= 3 fields + AES-256-GCM encrypted phone number)
INSERT INTO inquiries (name, email, subject, message, phone_encrypted, phone_last4, status)
VALUES
  ('Dr. Zeeshan Ali', 'instructor@itu.edu.pk', 'Bespoke Double-Breasted Suit Inquiry', 'I am inquiring regarding bespoke custom measurements for the upcoming faculty gala.', 'a1b2c3d4e5f60718293a4b5c:1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d:9876543210fedcba', '6543', 'new'),
  ('Ayesha Tariq', 'ayesha.tariq@gmail.com', 'Silk Trench Coat Sizing & Delivery', 'Could you please confirm if size M is eligible for same-day delivery in Lahore?', 'f6e5d4c3b2a10718293a4b5c:2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d1a:1234567890abcdef', '1234', 'in_progress')
ON CONFLICT DO NOTHING;
