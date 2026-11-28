import { query, closePool } from "./client";
import { hashPassword } from "../security/auth";
import { encryptField } from "../security/crypto";

export async function seedDb(): Promise<void> {
  console.log("[DB SEED] Seeding demo database records...");

  // 1. Users (Admin + Regular User)
  const adminPassHash = await hashPassword("Admin@1234");
  const userPassHash = await hashPassword("User@1234");

  await query(
    `INSERT INTO users (id, name, email, password_hash, role)
     VALUES 
       ($1, $2, $3, $4, 'admin'),
       ($5, $6, $7, $8, 'user')
     ON CONFLICT (email) DO UPDATE SET 
       password_hash = EXCLUDED.password_hash,
       role = EXCLUDED.role;`,
    [
      "usr_admin_001",
      "Lead Atelier Administrator",
      "admin@shopy.pk",
      adminPassHash,
      "usr_client_001",
      "Hammad Nawaz (Demo Client)",
      "user@shopy.pk",
      userPassHash,
    ]
  );
  console.log("  ✓ Admin & Client users seeded (admin@shopy.pk / user@shopy.pk)");

  // 2. Store Settings
  await query(
    `INSERT INTO store_settings (id, store_name, support_email, currency, currency_symbol, free_shipping_threshold, flat_shipping_rate, cod_enabled, bank_transfer_enabled)
     VALUES ('primary', 'SHOPY Atelier', 'concierge@shopy.pk', 'PKR', 'Rs.', 5000, 250, true, true)
     ON CONFLICT (id) DO UPDATE SET store_name = EXCLUDED.store_name;`
  );
  console.log("  ✓ Store settings seeded");

  // 3. Categories
  const categories = [
    {
      id: "cat_men",
      slug: "men",
      name: "Men's Collection",
      tagline: "Tailored luxury menswear and refined silhouettes",
      image: "https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=1000&q=80",
      description: "Handcrafted jackets, luxury shirts, and sartorial menswear.",
      featured: true,
    },
    {
      id: "cat_women",
      slug: "women",
      name: "Women's Collection",
      tagline: "Contemporary couture and effortless elegance",
      image: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1000&q=80",
      description: "Sophisticated dresses, tailored outerwear, and silk essentials.",
      featured: true,
    },
    {
      id: "cat_accessories",
      slug: "accessories",
      name: "Leather & Accessories",
      tagline: "Artisanal Italian leather goods and signature accents",
      image: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1000&q=80",
      description: "Top-grain leather belts, minimalist wallets, and scarves.",
      featured: true,
    },
    {
      id: "cat_footwear",
      slug: "footwear",
      name: "Footwear",
      tagline: "Hand-stitched leather oxfords and luxury loafers",
      image: "https://images.unsplash.com/photo-1533867617858-e7b97e060509?auto=format&fit=crop&w=1000&q=80",
      description: "Goodyear-welted dress shoes and casual footwear.",
      featured: false,
    },
  ];

  for (const c of categories) {
    await query(
      `INSERT INTO categories (id, slug, name, tagline, image, description, featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, tagline = EXCLUDED.tagline;`,
      [c.id, c.slug, c.name, c.tagline, c.image, c.description, c.featured]
    );
  }
  console.log("  ✓ Categories seeded");

  // 4. Products
  const products = [
    {
      id: "prod_001",
      name: "The Cashmere Peak-Lapel Blazer",
      slug: "cashmere-peak-lapel-blazer",
      category_id: "cat_men",
      category_slug: "men",
      category_label: "Men's Collection",
      price: 18500,
      original_price: 22000,
      description: "Woven from 100% Mongolian pure cashmere with structured shoulder pads, horn buttons, and full silk lining. A hallmark of modern tailoring.",
      tag: "NEW",
      images: [
        "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=1000&q=80",
      ],
      colors: [{ name: "Midnight Charcoal", hex: "#22252a" }, { name: "Oatmeal Beige", hex: "#d8cfc4" }],
      sizes: ["38R", "40R", "42R", "44R"],
      featured: true,
      in_stock: true,
      stock_count: 14,
    },
    {
      id: "prod_002",
      name: "Pure Mulberry Silk Trench Coat",
      slug: "pure-mulberry-silk-trench-coat",
      category_id: "cat_women",
      category_slug: "women",
      category_label: "Women's Collection",
      price: 24900,
      original_price: 28500,
      description: "Fluid silhouette trench crafted from high-density mulberry silk. Features storm flaps, belted waist, and bespoke gunmetal hardware.",
      tag: "FEATURED",
      images: [
        "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1000&q=80",
      ],
      colors: [{ name: "Camel", hex: "#c19a6b" }, { name: "Noir", hex: "#111111" }],
      sizes: ["S", "M", "L"],
      featured: true,
      in_stock: true,
      stock_count: 8,
    },
    {
      id: "prod_003",
      name: "Heritage Grain Weekender Duffle",
      slug: "heritage-grain-weekender-duffle",
      category_id: "cat_accessories",
      category_slug: "accessories",
      category_label: "Leather & Accessories",
      price: 12800,
      original_price: 15000,
      description: "Hand-burnished full-grain saddle leather travel bag with YKK Excella dual zippers and detachable padded canvas shoulder strap.",
      tag: "BESTSELLER",
      images: [
        "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1000&q=80",
      ],
      colors: [{ name: "Cognac Brown", hex: "#6e3f22" }, { name: "Matte Black", hex: "#1c1c1c" }],
      sizes: ["One Size"],
      featured: true,
      in_stock: true,
      stock_count: 22,
    },
    {
      id: "prod_004",
      name: "Belgian Loafer in French Calfskin",
      slug: "belgian-loafer-french-calfskin",
      category_id: "cat_footwear",
      category_slug: "footwear",
      category_label: "Footwear",
      price: 14500,
      original_price: 16500,
      description: "Classic apron-toe slip-on shoe with discreet bow detail. Hand-lasted in Portugal using butter-soft French box calfskin.",
      tag: "LIMITED",
      images: [
        "https://images.unsplash.com/photo-1614252235316-8c857d38b5f4?auto=format&fit=crop&w=1000&q=80",
      ],
      colors: [{ name: "Espresso", hex: "#3b2f2f" }],
      sizes: ["41 EU", "42 EU", "43 EU", "44 EU"],
      featured: false,
      in_stock: true,
      stock_count: 10,
    },
  ];

  for (const p of products) {
    await query(
      `INSERT INTO products (id, name, slug, category_id, category_slug, category_label, price, original_price, description, tag, images, colors, sizes, featured, in_stock, stock_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       ON CONFLICT (slug) DO UPDATE SET price = EXCLUDED.price, stock_count = EXCLUDED.stock_count;`,
      [
        p.id,
        p.name,
        p.slug,
        p.category_id,
        p.category_slug,
        p.category_label,
        p.price,
        p.original_price,
        p.description,
        p.tag,
        p.images,
        JSON.stringify(p.colors),
        p.sizes,
        p.featured,
        p.in_stock,
        p.stock_count,
      ]
    );
  }
  console.log("  ✓ Demonstration products seeded");

  // 5. Inquiries (with AES-256-GCM encrypted phone number demonstrating Part 1 crypto requirement)
  const phonePlain1 = "+92 300 9876543";
  const phonePlain2 = "+92 321 5551234";

  const encPhone1 = encryptField(phonePlain1);
  const encPhone2 = encryptField(phonePlain2);

  await query(
    `INSERT INTO inquiries (name, email, subject, message, phone_encrypted, phone_last4, status)
     VALUES 
       ($1, $2, $3, $4, $5, $6, 'new'),
       ($7, $8, $9, $10, $11, $12, 'in_progress')
     ON CONFLICT DO NOTHING;`,
    [
      "Dr. Zeeshan Ali",
      "instructor@itu.edu.pk",
      "Bespoke Double-Breasted Suit Inquiry",
      "I am inquiring regarding bespoke custom measurements for the upcoming academic faculty gala.",
      encPhone1.combined,
      phonePlain1.slice(-4),
      "Ayesha Tariq",
      "ayesha.tariq@gmail.com",
      "Silk Trench Coat Sizing & Delivery",
      "Could you please confirm if size M is eligible for same-day concierge delivery in Lahore?",
      encPhone2.combined,
      phonePlain2.slice(-4),
    ]
  );
  console.log("  ✓ Customer Inquiries with AES-256-GCM encrypted phone seeded");

  // 6. Orders
  await query(
    `INSERT INTO orders (id, order_number, user_id, subtotal, discount, shipping, total, status, payment_status, payment_method, shipping_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'CONFIRMED', 'PAID', 'cod', $8)
     ON CONFLICT (order_number) DO NOTHING;`,
    [
      "ord_demo_101",
      "SHP-2026-001",
      "usr_client_001",
      18500,
      0,
      0,
      18500,
      JSON.stringify({
        firstName: "Hammad",
        lastName: "Nawaz",
        address: "ITU Arfa Software Technology Park, Ferozepur Road",
        city: "Lahore",
        postalCode: "54600",
        phone: "+92 300 1234567",
      }),
    ]
  );

  await query(
    `INSERT INTO order_items (id, order_id, product_id, name, price, quantity, size, color)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO NOTHING;`,
    [
      "item_demo_101",
      "ord_demo_101",
      "prod_001",
      "The Cashmere Peak-Lapel Blazer",
      18500,
      1,
      "40R",
      "Midnight Charcoal",
    ]
  );
  console.log("  ✓ Sample order & order items seeded");
  console.log("[DB SEED COMPLETE] All demonstration data successfully populated!");
}

if (require.main === module) {
  seedDb()
    .then(() => closePool())
    .catch((err) => {
      console.error("[DB SEED FAILED]", err);
      process.exit(1);
    });
}
