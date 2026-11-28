import Database from "better-sqlite3";
import crypto from "node:crypto";
import path from "node:path";

const dbPath = path.resolve(process.cwd(), "shopease.db");
export const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER', 'ADMIN')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      street TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT NOT NULL,
      mrp REAL NOT NULL,
      discount_percent REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      specs TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS wishlist_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id),
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      subtotal REAL NOT NULL,
      total_savings REAL NOT NULL DEFAULT 0,
      delivery_fee REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('COD', 'UPI', 'RAZORPAY_GATEWAY')),
      payment_status TEXT NOT NULL DEFAULT 'PENDING',
      status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      upi_utr TEXT,
      cancellation_reason TEXT,
      return_reason TEXT,
      return_status TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL,
      unit_price REAL NOT NULL,
      mrp REAL NOT NULL,
      quantity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_tracking_events (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Order Inquiry',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
      admin_reply TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialCatalog();
}

function seedInitialCatalog() {
  const countRow = db.prepare("SELECT COUNT(*) AS count FROM products").get() as { count: number };
  if (countRow.count > 0) return;

  const products = [
    {
      id: "prod-anc-headphones",
      name: "AcousticPulse ANC Studio Headphones",
      description:
        "Over-ear hybrid active noise-canceling wireless headphones with 40mm custom neodymium drivers, memory foam ear cushions, multipoint Bluetooth 5.3, and 45-hour battery life.",
      category: "Audio & Tech",
      image_url: "/src/assets/images/product_wireless_headphones_1795836442651.jpg",
      mrp: 12999,
      discount_percent: 23,
      selling_price: 9999,
      stock: 24,
      is_featured: 1,
      specs: "45h Battery · USB-C Fast Charge · Dual-Mic ENC · Bluetooth 5.3",
    },
    {
      id: "prod-cobalt-smartwatch",
      name: "Chronos Cobalt AMOLED Smartwatch",
      description:
        "1.96-inch LTPO AMOLED always-on display housed in anodized aluminum. Tracks continuous SpO2, heart rate zones, dual-band GPS runs, and 7-day battery endurance with 5ATM water resistance.",
      category: "Wearables",
      image_url: "/src/assets/images/product_smartwatch_cobalt_1795836442442.jpg",
      mrp: 14999,
      discount_percent: 20,
      selling_price: 11999,
      stock: 18,
      is_featured: 1,
      specs: "1.96\" AMOLED · 5ATM Waterproof · Dual-Band GPS · 7-Day Battery",
    },
    {
      id: "prod-commuter-backpack",
      name: "Vero Weatherproof Commuter Pack 22L",
      description:
        "Structured ballistic nylon everyday carry backpack featuring a suspended 16-inch laptop sleeve, magnetic roll-top closure, waterproof YKK zippers, and luggage pass-through.",
      category: "Bags & Carry",
      image_url: "/src/assets/images/product_commuter_backpack_1795836442506.jpg",
      mrp: 5499,
      discount_percent: 18,
      selling_price: 4499,
      stock: 31,
      is_featured: 1,
      specs: "22L Capacity · 16\" Laptop Sleeve · IPX4 Water Resistant · 980g",
    },
    {
      id: "prod-gooseneck-kettle",
      name: "Atelier Matte Gooseneck Kettle 0.9L",
      description:
        "Precision PID temperature-controlled pour-over electric kettle with a 1200W rapid-boil element, 60-minute hold timer, and surgical-grade 304 stainless steel interior.",
      category: "Home & Kitchen",
      image_url: "/src/assets/images/product_ceramic_kettle_1795836442915.jpg",
      mrp: 6999,
      discount_percent: 15,
      selling_price: 5949,
      stock: 14,
      is_featured: 1,
      specs: "900ml · Variable Temp 40°C–100°C · 1200W · Stainless Interior",
    },
    {
      id: "prod-aero-sneakers",
      name: "Flyte Tempo Knit Running Shoes",
      description:
        "Responsive nitrogen-infused EVA midsole paired with engineered monofilament mesh upper for daily road miles, high-traction carbon rubber outsole, and featherweight stability.",
      category: "Footwear",
      image_url: "/src/assets/images/product_running_sneakers_1795836443835.jpg",
      mrp: 7999,
      discount_percent: 25,
      selling_price: 5999,
      stock: 22,
      is_featured: 1,
      specs: "238g Weight · 8mm Drop · Breathable Knit · High-Grip Rubber",
    },
    {
      id: "prod-magcharge-stand",
      name: "VoltDesk 3-in-1 Qi2 Magnetic Dock",
      description:
        "Weighted anodized aluminum charging station delivering 15W Qi2 magnetic fast charging for phone, watch puck, and wireless earbuds simultaneously with a braided USB-C cable.",
      category: "Accessories",
      image_url: "svg:wireless-dock",
      mrp: 4299,
      discount_percent: 19,
      selling_price: 3499,
      stock: 4,
      is_featured: 0,
      specs: "15W Qi2 Certified · CNC Aluminum · Braided 1.5m Cable",
    },
    {
      id: "prod-thermal-flask",
      name: "Kova Vacuum Insulated Bottle 750ml",
      description:
        "Double-wall copper-lined vacuum flask keeps beverages chilled for 24 hours or piping hot for 12 hours. Powder-coated cobalt finish resists scratches and fits standard cup holders.",
      category: "Home & Kitchen",
      image_url: "svg:insulated-flask",
      mrp: 1899,
      discount_percent: 16,
      selling_price: 1599,
      stock: 42,
      is_featured: 0,
      specs: "750ml · 18/8 Food-Grade Steel · Leakproof Cap · BPA-Free",
    },
  ];

  const insertProduct = db.prepare(`
    INSERT INTO products (
      id, name, description, category, image_url, mrp, discount_percent, selling_price, stock, is_featured, specs
    ) VALUES (
      @id, @name, @description, @category, @image_url, @mrp, @discount_percent, @selling_price, @stock, @is_featured, @specs
    )
  `);

  const insertReview = db.prepare(`
    INSERT INTO reviews (id, product_id, user_id, author_name, rating, comment)
    VALUES (?, ?, NULL, ?, ?, ?)
  `);

  const seedTx = db.transaction(() => {
    for (const p of products) {
      insertProduct.run(p);
    }

    const sampleReviews: Array<[string, string, number, string]> = [
      [
        "prod-anc-headphones",
        "Ananya Nair",
        5,
        "Noise cancellation completely silences metro noise and the clamping force stays comfortable during 6-hour flights.",
      ],
      [
        "prod-anc-headphones",
        "Rohan Mehta",
        4,
        "Balanced acoustic profile with crisp vocals. Multipoint switching between laptop and phone is seamless.",
      ],
      [
        "prod-cobalt-smartwatch",
        "Vikramaditya Rao",
        5,
        "GPS lock happens in under four seconds and the cobalt finish looks sharp enough for office wear.",
      ],
      [
        "prod-commuter-backpack",
        "Sneha Kulkarni",
        5,
        "Survived heavy monsoon rain without a single damp spot inside. The laptop compartment is well-suspended.",
      ],
      [
        "prod-gooseneck-kettle",
        "Kabir Verma",
        5,
        "Holds exact 93°C brew temperature reliably and the balanced spout makes slow pour-overs effortless.",
      ],
      [
        "prod-aero-sneakers",
        "Meera Iyer",
        5,
        "Light on the feet with steady heel lockdown during 10K tempo runs.",
      ],
    ];

    for (const [productId, author, rating, comment] of sampleReviews) {
      insertReview.run(crypto.randomUUID(), productId, author, rating, comment);
    }
  });

  seedTx();
}
