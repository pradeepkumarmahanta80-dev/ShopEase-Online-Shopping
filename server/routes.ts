import crypto from "node:crypto";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { AuthRequest } from "./auth.ts";
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  signToken,
  verifyPassword,
} from "./auth.ts";
import { db } from "./db.ts";

export const apiRouter = express.Router();

class HttpError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const VALID_ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "PENDING_VERIFICATION",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
] as const;

function sanitizeImageUrl(url: string): string {
  const trimmed = url.trim();
  if (trimmed.startsWith("svg:") || trimmed.startsWith("/src/assets/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // fallback handled below
  }
  throw new HttpError(400, "Image URL must be an https://, http://, or local asset path");
}

function getCartSummary(userId: string) {
  const items = db
    .prepare(
      `SELECT c.id, c.product_id, c.quantity, p.name, p.category, p.image_url, p.mrp, p.discount_percent, p.selling_price, p.stock
       FROM cart_items c
       JOIN products p ON p.id = c.product_id
       WHERE c.user_id = ? AND p.is_active = 1
       ORDER BY p.name ASC`
    )
    .all(userId) as Array<{
    id: string;
    product_id: string;
    quantity: number;
    name: string;
    category: string;
    image_url: string;
    mrp: number;
    discount_percent: number;
    selling_price: number;
    stock: number;
  }>;

  let subtotal = 0;
  let mrpTotal = 0;
  for (const item of items) {
    subtotal += item.selling_price * item.quantity;
    mrpTotal += item.mrp * item.quantity;
  }
  const totalSavings = Math.max(0, Number((mrpTotal - subtotal).toFixed(2)));
  const deliveryFee = subtotal === 0 || subtotal >= 999 ? 0 : 49;
  const grandTotal = Number((subtotal + deliveryFee).toFixed(2));

  return {
    items,
    subtotal: Number(subtotal.toFixed(2)),
    totalSavings,
    deliveryFee,
    grandTotal,
  };
}

function getOrderWithDetails(orderId: string) {
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId) as Record<string, unknown> | undefined;
  if (!order) return null;
  const items = db.prepare("SELECT * FROM order_items WHERE order_id = ?").all(orderId);
  const trackingEvents = db
    .prepare("SELECT * FROM order_tracking_events WHERE order_id = ? ORDER BY created_at ASC, rowid ASC")
    .all(orderId);
  return { ...order, items, trackingEvents };
}

function addNotification(userId: string, orderId: string | null, title: string, message: string) {
  db.prepare(
    "INSERT INTO notifications (id, user_id, order_id, title, message) VALUES (?, ?, ?, ?, ?)"
  ).run(crypto.randomUUID(), userId, orderId, title, message);
}

function generateOrderNumber(): string {
  const rand = crypto.randomInt(10000, 99999);
  const ts = Date.now().toString().slice(-4);
  return `SE-${ts}${rand}`;
}

function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  return {
    enabled: Boolean(keyId && keySecret),
    keyId,
    keySecret,
  };
}

// ---------- AUTH ROUTES ----------
const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").max(120),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

apiRouter.post("/auth/register", (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const email = data.email.toLowerCase();
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) throw new HttpError(409, "An account with this email already exists");

    const id = crypto.randomUUID();
    const passwordHash = hashPassword(data.password);
    db.prepare(
      "INSERT INTO users (id, name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, 'CUSTOMER')"
    ).run(id, data.name, email, data.phone, passwordHash);

    const user = { id, name: data.name, email, phone: data.phone, role: "CUSTOMER" as const };
    const token = signToken({ userId: id, email, role: "CUSTOMER" });
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

apiRouter.post("/auth/login", (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const email = data.email.toLowerCase();
    const row = db
      .prepare("SELECT id, name, email, phone, password_hash, role FROM users WHERE email = ?")
      .get(email) as
      | { id: string; name: string; email: string; phone: string; password_hash: string; role: "CUSTOMER" | "ADMIN" }
      | undefined;

    if (!row || !verifyPassword(data.password, row.password_hash)) {
      throw new HttpError(401, "Invalid email or password");
    }

    const token = signToken({ userId: row.id, email: row.email, role: row.role });
    res.json({
      token,
      user: { id: row.id, name: row.name, email: row.email, phone: row.phone, role: row.role },
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/auth/me", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const user = db
      .prepare("SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?")
      .get(req.user!.userId);
    if (!user) throw new HttpError(404, "Account not found");
    res.json(user);
  } catch (err) {
    next(err);
  }
});

apiRouter.patch("/auth/me", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().trim().min(2).max(80),
        phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
      })
      .parse(req.body);

    db.prepare("UPDATE users SET name = ?, phone = ? WHERE id = ?").run(
      data.name,
      data.phone,
      req.user!.userId
    );
    const updated = db
      .prepare("SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?")
      .get(req.user!.userId);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ---------- ADMIN BOOTSTRAP & PASSCODE AUTH ----------
apiRouter.get("/admin/bootstrap-status", (_req, res) => {
  const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const adminRow = db.prepare("SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1").get();
  res.json({
    envPasscodeConfigured: envPasscodeSet,
    needsFirstRunSetup: !envPasscodeSet && !adminRow,
    adminClaimed: Boolean(adminRow),
  });
});

apiRouter.post("/admin/bootstrap", (req, res, next) => {
  try {
    if (process.env.ADMIN_PASSCODE?.trim()) {
      throw new HttpError(403, "Admin access is controlled by the server ADMIN_PASSCODE secret.");
    }
    const data = z
      .object({
        name: z.string().trim().min(2).max(80),
        email: z.string().trim().email(),
        phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
        password: z.string().min(8, "Admin password must be at least 8 characters"),
      })
      .parse(req.body);

    const email = data.email.toLowerCase();
    const id = crypto.randomUUID();
    const passwordHash = hashPassword(data.password);

    const claimTx = db.transaction(() => {
      const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1").get();
      if (existingAdmin) {
        throw new HttpError(409, "An administrator account has already been claimed. Please sign in.");
      }
      const existingEmail = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
      if (existingEmail) {
        throw new HttpError(409, "This email is already registered as a customer account.");
      }
      db.prepare(
        "INSERT INTO users (id, name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, 'ADMIN')"
      ).run(id, data.name, email, data.phone, passwordHash);
    });

    claimTx();
    const token = signToken({ userId: id, email, role: "ADMIN" });
    res.status(201).json({
      token,
      user: { id, name: data.name, email, phone: data.phone, role: "ADMIN" },
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/admin/passcode-login", (req, res, next) => {
  try {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (!envPasscode) {
      throw new HttpError(400, "Server ADMIN_PASSCODE is not configured. Use Admin email/password login.");
    }
    const { passcode } = z.object({ passcode: z.string().min(1) }).parse(req.body);
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new HttpError(401, "Invalid administrator passcode");
    }

    let adminUser = db
      .prepare("SELECT id, name, email, phone, role FROM users WHERE role = 'ADMIN' LIMIT 1")
      .get() as
      | { id: string; name: string; email: string; phone: string; role: "ADMIN" }
      | undefined;

    if (!adminUser) {
      const id = crypto.randomUUID();
      const email = "admin@shopease.local";
      db.prepare(
        "INSERT INTO users (id, name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, 'ADMIN')"
      ).run(id, "ShopEase Admin", email, "9999999999", hashPassword(envPasscode));
      adminUser = { id, name: "ShopEase Admin", email, phone: "9999999999", role: "ADMIN" };
    }

    const token = signToken({ userId: adminUser.id, email: adminUser.email, role: "ADMIN" });
    res.json({ token, user: adminUser });
  } catch (err) {
    next(err);
  }
});

// ---------- PRODUCT & REVIEW ROUTES ----------
apiRouter.get("/products", (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const sort = typeof req.query.sort === "string" ? req.query.sort : "featured";

    const conditions: string[] = ["p.is_active = 1"];
    const params: unknown[] = [];

    if (search) {
      conditions.push("(p.name LIKE ? OR p.description LIKE ? OR p.category LIKE ?)");
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (category && category !== "All") {
      conditions.push("p.category = ?");
      params.push(category);
    }

    let orderClause = "p.is_featured DESC, p.created_at DESC";
    if (sort === "price_asc") orderClause = "p.selling_price ASC";
    else if (sort === "price_desc") orderClause = "p.selling_price DESC";
    else if (sort === "discount") orderClause = "p.discount_percent DESC";
    else if (sort === "rating") orderClause = "average_rating DESC";

    const products = db
      .prepare(
        `SELECT p.*,
                COALESCE(ROUND(AVG(r.rating), 1), 0) AS average_rating,
                COUNT(r.id) AS review_count
         FROM products p
         LEFT JOIN reviews r ON r.product_id = p.id
         WHERE ${conditions.join(" AND ")}
         GROUP BY p.id
         ORDER BY ${orderClause}`
      )
      .all(...params);

    const categoriesRows = db
      .prepare("SELECT DISTINCT category FROM products WHERE is_active = 1 ORDER BY category ASC")
      .all() as Array<{ category: string }>;

    res.json({
      products,
      categories: ["All", ...categoriesRows.map((c) => c.category)],
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/products/:id", (req, res, next) => {
  try {
    const product = db
      .prepare(
        `SELECT p.*,
                COALESCE(ROUND(AVG(r.rating), 1), 0) AS average_rating,
                COUNT(r.id) AS review_count
         FROM products p
         LEFT JOIN reviews r ON r.product_id = p.id
         WHERE p.id = ? AND p.is_active = 1
         GROUP BY p.id`
      )
      .get(req.params.id);

    if (!product) throw new HttpError(404, "Product not found");

    const reviews = db
      .prepare(
        "SELECT id, product_id, author_name, rating, comment, created_at FROM reviews WHERE product_id = ? ORDER BY created_at DESC"
      )
      .all(req.params.id);

    res.json({ ...(product as Record<string, unknown>), reviews });
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/products/:id/reviews", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const data = z
      .object({
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(5, "Review must be at least 5 characters").max(600),
      })
      .parse(req.body);

    const product = db
      .prepare("SELECT id FROM products WHERE id = ? AND is_active = 1")
      .get(req.params.id);
    if (!product) throw new HttpError(404, "Product not found");

    const user = db
      .prepare("SELECT name FROM users WHERE id = ?")
      .get(req.user!.userId) as { name: string } | undefined;
    if (!user) throw new HttpError(404, "User not found");

    const existing = db
      .prepare("SELECT id FROM reviews WHERE product_id = ? AND user_id = ?")
      .get(req.params.id, req.user!.userId) as { id: string } | undefined;

    if (existing) {
      db.prepare("UPDATE reviews SET rating = ?, comment = ?, created_at = datetime('now') WHERE id = ?").run(
        data.rating,
        data.comment,
        existing.id
      );
      const updated = db.prepare("SELECT * FROM reviews WHERE id = ?").get(existing.id);
      res.status(200).json(updated);
      return;
    }

    const reviewId = crypto.randomUUID();
    db.prepare(
      "INSERT INTO reviews (id, product_id, user_id, author_name, rating, comment) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(reviewId, req.params.id, req.user!.userId, user.name, data.rating, data.comment);

    const created = db.prepare("SELECT * FROM reviews WHERE id = ?").get(reviewId);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// ---------- WISHLIST & CART ROUTES ----------
apiRouter.get("/wishlist", requireAuth, (req: AuthRequest, res) => {
  const items = db
    .prepare(
      `SELECT p.*,
              COALESCE(ROUND(AVG(r.rating), 1), 0) AS average_rating,
              COUNT(r.id) AS review_count
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       LEFT JOIN reviews r ON r.product_id = p.id
       WHERE w.user_id = ? AND p.is_active = 1
       GROUP BY p.id
       ORDER BY p.name ASC`
    )
    .all(req.user!.userId);
  res.json(items);
});

apiRouter.post("/wishlist/toggle", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const { productId } = z.object({ productId: z.string().min(1) }).parse(req.body);
    const product = db
      .prepare("SELECT id FROM products WHERE id = ? AND is_active = 1")
      .get(productId);
    if (!product) throw new HttpError(404, "Product not found");

    const existing = db
      .prepare("SELECT id FROM wishlist_items WHERE user_id = ? AND product_id = ?")
      .get(req.user!.userId, productId) as { id: string } | undefined;

    if (existing) {
      db.prepare("DELETE FROM wishlist_items WHERE id = ?").run(existing.id);
      res.json({ wishlisted: false });
      return;
    }

    db.prepare("INSERT INTO wishlist_items (id, user_id, product_id) VALUES (?, ?, ?)").run(
      crypto.randomUUID(),
      req.user!.userId,
      productId
    );
    res.json({ wishlisted: true });
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/cart", requireAuth, (req: AuthRequest, res) => {
  res.json(getCartSummary(req.user!.userId));
});

apiRouter.post("/cart", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const { productId, quantity } = z
      .object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(20).default(1),
      })
      .parse(req.body);

    const product = db
      .prepare("SELECT id, stock, is_active FROM products WHERE id = ?")
      .get(productId) as { id: string; stock: number; is_active: number } | undefined;
    if (!product || !product.is_active) throw new HttpError(404, "Product is unavailable");

    const existing = db
      .prepare("SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?")
      .get(req.user!.userId, productId) as { id: string; quantity: number } | undefined;

    const desiredQty = (existing?.quantity || 0) + quantity;
    if (desiredQty > product.stock) {
      throw new HttpError(400, `Only ${product.stock} unit(s) available in stock`);
    }

    if (existing) {
      db.prepare("UPDATE cart_items SET quantity = ? WHERE id = ?").run(desiredQty, existing.id);
    } else {
      db.prepare("INSERT INTO cart_items (id, user_id, product_id, quantity) VALUES (?, ?, ?, ?)").run(
        crypto.randomUUID(),
        req.user!.userId,
        productId,
        desiredQty
      );
    }
    res.json(getCartSummary(req.user!.userId));
  } catch (err) {
    next(err);
  }
});

apiRouter.patch("/cart/:productId", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const { quantity } = z.object({ quantity: z.number().int().min(0).max(20) }).parse(req.body);
    if (quantity === 0) {
      db.prepare("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?").run(
        req.user!.userId,
        req.params.productId
      );
      res.json(getCartSummary(req.user!.userId));
      return;
    }

    const product = db
      .prepare("SELECT stock, is_active FROM products WHERE id = ?")
      .get(req.params.productId) as { stock: number; is_active: number } | undefined;
    if (!product || !product.is_active) throw new HttpError(404, "Product unavailable");
    if (quantity > product.stock) {
      throw new HttpError(400, `Only ${product.stock} unit(s) available in stock`);
    }

    db.prepare("UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?").run(
      quantity,
      req.user!.userId,
      req.params.productId
    );
    res.json(getCartSummary(req.user!.userId));
  } catch (err) {
    next(err);
  }
});

apiRouter.delete("/cart/:productId", requireAuth, (req: AuthRequest, res) => {
  db.prepare("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?").run(
    req.user!.userId,
    req.params.productId
  );
  res.json(getCartSummary(req.user!.userId));
});

// ---------- ADDRESSES CRUD ----------
const addressSchema = z.object({
  label: z.string().trim().min(1, "Label is required").max(30),
  full_name: z.string().trim().min(2, "Full name is required").max(80),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  street: z.string().trim().min(5, "Street address is required").max(200),
  city: z.string().trim().min(2, "City is required").max(60),
  state: z.string().trim().min(2, "State is required").max(60),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit PIN code"),
  is_default: z.boolean().optional().default(false),
});

apiRouter.get("/addresses", requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare("SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC")
    .all(req.user!.userId);
  res.json(rows);
});

apiRouter.post("/addresses", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const data = addressSchema.parse(req.body);
    const id = crypto.randomUUID();
    const tx = db.transaction(() => {
      const count = (
        db.prepare("SELECT COUNT(*) AS count FROM addresses WHERE user_id = ?").get(req.user!.userId) as {
          count: number;
        }
      ).count;
      const shouldDefault = data.is_default || count === 0 ? 1 : 0;
      if (shouldDefault) {
        db.prepare("UPDATE addresses SET is_default = 0 WHERE user_id = ?").run(req.user!.userId);
      }
      db.prepare(
        `INSERT INTO addresses (id, user_id, label, full_name, phone, street, city, state, pincode, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.user!.userId,
        data.label,
        data.full_name,
        data.phone,
        data.street,
        data.city,
        data.state,
        data.pincode,
        shouldDefault
      );
    });
    tx();
    const created = db.prepare("SELECT * FROM addresses WHERE id = ?").get(id);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

apiRouter.patch("/addresses/:id", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const data = addressSchema.parse(req.body);
    const existing = db
      .prepare("SELECT id FROM addresses WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user!.userId);
    if (!existing) throw new HttpError(404, "Address not found");

    const tx = db.transaction(() => {
      if (data.is_default) {
        db.prepare("UPDATE addresses SET is_default = 0 WHERE user_id = ?").run(req.user!.userId);
      }
      db.prepare(
        `UPDATE addresses
         SET label = ?, full_name = ?, phone = ?, street = ?, city = ?, state = ?, pincode = ?, is_default = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        data.label,
        data.full_name,
        data.phone,
        data.street,
        data.city,
        data.state,
        data.pincode,
        data.is_default ? 1 : 0,
        req.params.id,
        req.user!.userId
      );
    });
    tx();
    res.json(db.prepare("SELECT * FROM addresses WHERE id = ?").get(req.params.id));
  } catch (err) {
    next(err);
  }
});

apiRouter.delete("/addresses/:id", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const result = db
      .prepare("DELETE FROM addresses WHERE id = ? AND user_id = ?")
      .run(req.params.id, req.user!.userId);
    if (result.changes === 0) throw new HttpError(404, "Address not found");
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// ---------- PAYMENT CONFIG & CHECKOUT ----------
apiRouter.get("/payment/config", (_req, res) => {
  const rz = getRazorpayCredentials();
  const upiVpa = process.env.UPI_VPA?.trim() || "";
  res.json({
    razorpayEnabled: rz.enabled,
    razorpayKeyId: rz.enabled ? rz.keyId : null,
    upiVpaConfigured: Boolean(upiVpa),
    upiVpa: upiVpa || "shopease.merchant@upi",
    merchantName: "ShopEase Retail",
  });
});

const checkoutSchema = z.object({
  customerName: z.string().trim().min(2, "Recipient name is required").max(80),
  customerPhone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  customerEmail: z.string().trim().email("Enter a valid email address"),
  street: z.string().trim().min(5, "Street address is required").max(200),
  city: z.string().trim().min(2, "City is required").max(60),
  state: z.string().trim().min(2, "State is required").max(60),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit PIN code"),
  paymentMethod: z.enum(["COD", "UPI", "RAZORPAY_GATEWAY"]),
  saveAddress: z.boolean().optional().default(false),
  buyNowItem: z
    .object({
      productId: z.string().min(1),
      quantity: z.number().int().min(1).max(20),
    })
    .optional(),
});

apiRouter.post("/orders/checkout", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = checkoutSchema.parse(req.body);
    const userId = req.user!.userId;
    const shippingAddress = `${data.street}, ${data.city}, ${data.state} - ${data.pincode}`;

    const razorpayCreds = getRazorpayCredentials();
    if (data.paymentMethod === "RAZORPAY_GATEWAY" && !razorpayCreds.enabled) {
      throw new HttpError(
        503,
        "Card & Netbanking Gateway is not configured on the server (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing). Please select Cash on Delivery or UPI Verification.",
        "GATEWAY_NOT_CONFIGURED"
      );
    }

    // Gather items strictly from DB pricing
    let lineItems: Array<{
      productId: string;
      name: string;
      image_url: string;
      selling_price: number;
      mrp: number;
      stock: number;
      quantity: number;
    }> = [];

    if (data.buyNowItem) {
      const p = db
        .prepare("SELECT id, name, image_url, selling_price, mrp, stock, is_active FROM products WHERE id = ?")
        .get(data.buyNowItem.productId) as
        | { id: string; name: string; image_url: string; selling_price: number; mrp: number; stock: number; is_active: number }
        | undefined;
      if (!p || !p.is_active) throw new HttpError(404, "Selected product is unavailable");
      lineItems = [
        {
          productId: p.id,
          name: p.name,
          image_url: p.image_url,
          selling_price: p.selling_price,
          mrp: p.mrp,
          stock: p.stock,
          quantity: data.buyNowItem.quantity,
        },
      ];
    } else {
      const cartRows = db
        .prepare(
          `SELECT c.product_id AS productId, c.quantity, p.name, p.image_url, p.selling_price, p.mrp, p.stock
           FROM cart_items c
           JOIN products p ON p.id = c.product_id
           WHERE c.user_id = ? AND p.is_active = 1`
        )
        .all(userId) as typeof lineItems;
      lineItems = cartRows;
    }

    if (lineItems.length === 0) {
      throw new HttpError(400, "Your cart is empty");
    }

    let subtotal = 0;
    let mrpTotal = 0;
    for (const item of lineItems) {
      if (item.stock < item.quantity) {
        throw new HttpError(400, `Insufficient stock for ${item.name} (${item.stock} left)`);
      }
      subtotal += item.selling_price * item.quantity;
      mrpTotal += item.mrp * item.quantity;
    }
    subtotal = Number(subtotal.toFixed(2));
    const totalSavings = Math.max(0, Number((mrpTotal - subtotal).toFixed(2)));
    const deliveryFee = subtotal >= 999 ? 0 : 49;
    const totalAmount = Number((subtotal + deliveryFee).toFixed(2));

    const orderId = crypto.randomUUID();
    const orderNumber = generateOrderNumber();

    // Save address if requested
    if (data.saveAddress) {
      db.prepare(
        `INSERT INTO addresses (id, user_id, label, full_name, phone, street, city, state, pincode, is_default)
         VALUES (?, ?, 'Saved', ?, ?, ?, ?, ?, ?, 0)`
      ).run(
        crypto.randomUUID(),
        userId,
        data.customerName,
        data.customerPhone,
        data.street,
        data.city,
        data.state,
        data.pincode
      );
    }

    if (data.paymentMethod === "COD") {
      const codTx = db.transaction(() => {
        for (const item of lineItems) {
          const dec = db
            .prepare("UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ? AND stock >= ?")
            .run(item.quantity, item.productId, item.quantity);
          if (dec.changes === 0) {
            throw new HttpError(409, `${item.name} went out of stock during checkout`);
          }
        }

        db.prepare(
          `INSERT INTO orders (
            id, order_number, user_id, customer_name, customer_phone, customer_email,
            shipping_address, subtotal, total_savings, delivery_fee, total_amount,
            payment_method, payment_status, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COD', 'COD_PENDING', 'CONFIRMED')`
        ).run(
          orderId,
          orderNumber,
          userId,
          data.customerName,
          data.customerPhone,
          data.customerEmail,
          shippingAddress,
          subtotal,
          totalSavings,
          deliveryFee,
          totalAmount
        );

        const insertItem = db.prepare(
          `INSERT INTO order_items (id, order_id, product_id, product_name, product_image, unit_price, mrp, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const item of lineItems) {
          insertItem.run(
            crypto.randomUUID(),
            orderId,
            item.productId,
            item.name,
            item.image_url,
            item.selling_price,
            item.mrp,
            item.quantity
          );
        }

        db.prepare(
          "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'CONFIRMED', ?)"
        ).run(crypto.randomUUID(), orderId, "Order confirmed via Cash on Delivery. Preparing shipment.");

        if (!data.buyNowItem) {
          db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(userId);
        }

        addNotification(
          userId,
          orderId,
          `Order ${orderNumber} Confirmed`,
          `Your Cash on Delivery order of ₹${totalAmount.toLocaleString("en-IN")} has been confirmed.`
        );
      });

      codTx();
      res.status(201).json({
        gatewayRequired: false,
        upiIntentRequired: false,
        order: getOrderWithDetails(orderId),
      });
      return;
    }

    if (data.paymentMethod === "UPI") {
      // Honest UPI payment intent: creates order in PENDING_PAYMENT without falsely confirming payment
      const upiVpa = process.env.UPI_VPA?.trim() || "shopease.merchant@upi";
      const upiDeepLink = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(
        "ShopEase"
      )}&tr=${encodeURIComponent(orderNumber)}&tn=${encodeURIComponent(
        `ShopEase Order ${orderNumber}`
      )}&am=${totalAmount.toFixed(2)}&cu=INR`;

      const upiTx = db.transaction(() => {
        db.prepare(
          `INSERT INTO orders (
            id, order_number, user_id, customer_name, customer_phone, customer_email,
            shipping_address, subtotal, total_savings, delivery_fee, total_amount,
            payment_method, payment_status, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UPI', 'PENDING', 'PENDING_PAYMENT')`
        ).run(
          orderId,
          orderNumber,
          userId,
          data.customerName,
          data.customerPhone,
          data.customerEmail,
          shippingAddress,
          subtotal,
          totalSavings,
          deliveryFee,
          totalAmount
        );

        const insertItem = db.prepare(
          `INSERT INTO order_items (id, order_id, product_id, product_name, product_image, unit_price, mrp, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const item of lineItems) {
          insertItem.run(
            crypto.randomUUID(),
            orderId,
            item.productId,
            item.name,
            item.image_url,
            item.selling_price,
            item.mrp,
            item.quantity
          );
        }

        db.prepare(
          "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'PENDING_PAYMENT', ?)"
        ).run(
          crypto.randomUUID(),
          orderId,
          "Awaiting UPI payment completion and 12-digit UTR reference verification."
        );
      });

      upiTx();
      res.status(201).json({
        gatewayRequired: false,
        upiIntentRequired: true,
        upiDeepLink,
        upiVpa,
        order: getOrderWithDetails(orderId),
      });
      return;
    }

    // Real Razorpay Gateway Order creation via Razorpay REST API
    const amountPaise = Math.round(totalAmount * 100);
    const basicAuth = Buffer.from(`${razorpayCreds.keyId}:${razorpayCreds.keySecret}`).toString("base64");
    const rzResp = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: orderNumber,
        notes: { orderId, userId },
      }),
    });

    if (!rzResp.ok) {
      const errText = await rzResp.text();
      console.error("Razorpay order creation failed:", errText);
      throw new HttpError(502, "Payment gateway declined order creation. Check Razorpay credentials.");
    }

    const rzOrder = (await rzResp.json()) as { id: string; amount: number; currency: string };

    const rzTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO orders (
          id, order_number, user_id, customer_name, customer_phone, customer_email,
          shipping_address, subtotal, total_savings, delivery_fee, total_amount,
          payment_method, payment_status, status, razorpay_order_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RAZORPAY_GATEWAY', 'PENDING', 'PENDING_PAYMENT', ?)`
      ).run(
        orderId,
        orderNumber,
        userId,
        data.customerName,
        data.customerPhone,
        data.customerEmail,
        shippingAddress,
        subtotal,
        totalSavings,
        deliveryFee,
        totalAmount,
        rzOrder.id
      );

      const insertItem = db.prepare(
        `INSERT INTO order_items (id, order_id, product_id, product_name, product_image, unit_price, mrp, quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of lineItems) {
        insertItem.run(
          crypto.randomUUID(),
          orderId,
          item.productId,
          item.name,
          item.image_url,
          item.selling_price,
          item.mrp,
          item.quantity
        );
      }

      db.prepare(
        "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'PENDING_PAYMENT', ?)"
      ).run(crypto.randomUUID(), orderId, "Razorpay checkout session initiated. Awaiting gateway confirmation.");
    });

    rzTx();
    res.status(201).json({
      gatewayRequired: true,
      upiIntentRequired: false,
      razorpayOrderId: rzOrder.id,
      amountPaise: rzOrder.amount,
      currency: rzOrder.currency,
      keyId: razorpayCreds.keyId,
      order: getOrderWithDetails(orderId),
    });
  } catch (err) {
    next(err);
  }
});

// Submit real UPI UTR reference for verification (does NOT falsely mark PAID until verified)
apiRouter.post("/orders/:id/submit-upi-ref", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const { utr } = z
      .object({
        utr: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9]{10,24}$/, "Enter a valid 10–24 character UPI UTR / transaction reference"),
      })
      .parse(req.body);

    const order = db
      .prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user!.userId) as
      | { id: string; order_number: string; payment_method: string; status: string }
      | undefined;

    if (!order) throw new HttpError(404, "Order not found");
    if (order.payment_method !== "UPI") throw new HttpError(400, "Order is not a UPI order");
    if (order.status !== "PENDING_PAYMENT") {
      throw new HttpError(400, "UPI reference has already been submitted for this order");
    }

    const tx = db.transaction(() => {
      db.prepare(
        "UPDATE orders SET upi_utr = ?, payment_status = 'VERIFICATION_PENDING', status = 'PENDING_VERIFICATION', updated_at = datetime('now') WHERE id = ?"
      ).run(utr.toUpperCase(), order.id);

      db.prepare(
        "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'PENDING_VERIFICATION', ?)"
      ).run(
        crypto.randomUUID(),
        order.id,
        `UPI UTR ${utr.toUpperCase()} submitted. Pending payment verification before dispatch.`
      );

      db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(req.user!.userId);

      addNotification(
        req.user!.userId,
        order.id,
        `UPI Reference Submitted (${order.order_number})`,
        `UTR ${utr.toUpperCase()} received and queued for payment verification.`
      );
    });

    tx();
    res.json(getOrderWithDetails(order.id));
  } catch (err) {
    next(err);
  }
});

// Cryptographic Razorpay HMAC-SHA256 verification
apiRouter.post("/orders/verify-razorpay", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = z
      .object({
        orderId: z.string().min(1),
        razorpayOrderId: z.string().min(1),
        razorpayPaymentId: z.string().min(1),
        razorpaySignature: z.string().min(1),
      })
      .parse(req.body);

    const creds = getRazorpayCredentials();
    if (!creds.enabled) throw new HttpError(503, "Razorpay credentials not configured");

    const order = db
      .prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?")
      .get(orderId, req.user!.userId) as
      | { id: string; order_number: string; razorpay_order_id: string | null; status: string; total_amount: number }
      | undefined;

    if (!order) throw new HttpError(404, "Order not found");
    if (order.razorpay_order_id !== razorpayOrderId) {
      throw new HttpError(400, "Razorpay Order ID mismatch");
    }
    if (order.status === "CONFIRMED") {
      res.json(getOrderWithDetails(order.id));
      return;
    }

    const expectedSig = crypto
      .createHmac("sha256", creds.keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    const sigA = Buffer.from(expectedSig, "utf8");
    const sigB = Buffer.from(razorpaySignature, "utf8");
    if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
      db.prepare("UPDATE orders SET payment_status = 'FAILED', updated_at = datetime('now') WHERE id = ?").run(
        order.id
      );
      throw new HttpError(400, "Payment signature verification failed. Order was not confirmed.");
    }

    const items = db
      .prepare("SELECT product_id, product_name, quantity FROM order_items WHERE order_id = ?")
      .all(order.id) as Array<{ product_id: string; product_name: string; quantity: number }>;

    const verifyTx = db.transaction(() => {
      for (const item of items) {
        const dec = db
          .prepare("UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ? AND stock >= ?")
          .run(item.quantity, item.product_id, item.quantity);
        if (dec.changes === 0) {
          throw new HttpError(409, `Insufficient stock for ${item.product_name} upon confirmation`);
        }
      }

      db.prepare(
        `UPDATE orders
         SET payment_status = 'PAID', status = 'CONFIRMED', razorpay_payment_id = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(razorpayPaymentId, order.id);

      db.prepare(
        "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'CONFIRMED', ?)"
      ).run(crypto.randomUUID(), order.id, `Payment verified (${razorpayPaymentId}). Preparing shipment.`);

      db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(req.user!.userId);

      addNotification(
        req.user!.userId,
        order.id,
        `Payment Confirmed (${order.order_number})`,
        `We received ₹${order.total_amount.toLocaleString("en-IN")} via Razorpay. Your order is confirmed.`
      );
    });

    verifyTx();
    res.json(getOrderWithDetails(order.id));
  } catch (err) {
    next(err);
  }
});

// Razorpay server-to-server webhook
apiRouter.post("/webhooks/razorpay", express.raw({ type: "application/json" }), (req, res) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    res.status(503).json({ message: "Webhook secret not configured" });
    return;
  }
  const sig = req.headers["x-razorpay-signature"];
  if (typeof sig !== "string") {
    res.status(400).json({ message: "Missing signature" });
    return;
  }
  const bodyBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
  const expected = crypto.createHmac("sha256", webhookSecret).update(bodyBuf).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(sig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(400).json({ message: "Invalid webhook signature" });
    return;
  }
  res.json({ received: true });
});

// ---------- CUSTOMER ORDERS, CANCELLATION & RETURNS ----------
apiRouter.get("/orders", requireAuth, (req: AuthRequest, res) => {
  const orders = db
    .prepare("SELECT id FROM orders WHERE user_id = ? ORDER BY created_at DESC")
    .all(req.user!.userId) as Array<{ id: string }>;
  res.json(orders.map((o) => getOrderWithDetails(o.id)));
});

apiRouter.get("/orders/:id", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const order = db
      .prepare("SELECT id, user_id FROM orders WHERE id = ?")
      .get(req.params.id) as { id: string; user_id: string } | undefined;
    if (!order) throw new HttpError(404, "Order not found");
    if (order.user_id !== req.user!.userId && req.user!.role !== "ADMIN") {
      throw new HttpError(403, "Access denied");
    }
    res.json(getOrderWithDetails(order.id));
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/orders/:id/cancel", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const { reason } = z
      .object({ reason: z.string().trim().min(3, "Please provide a cancellation reason").max(300) })
      .parse(req.body);

    const order = db
      .prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user!.userId) as
      | { id: string; order_number: string; status: string; payment_status: string }
      | undefined;

    if (!order) throw new HttpError(404, "Order not found");
    if (!["PENDING_PAYMENT", "PENDING_VERIFICATION", "CONFIRMED", "PACKED"].includes(order.status)) {
      throw new HttpError(400, `Cannot cancel order once status is ${order.status}`);
    }

    const items = db
      .prepare("SELECT product_id, quantity FROM order_items WHERE order_id = ?")
      .all(order.id) as Array<{ product_id: string; quantity: number }>;

    const cancelTx = db.transaction(() => {
      // Only restore stock if stock was already deducted (CONFIRMED or PACKED)
      if (order.status === "CONFIRMED" || order.status === "PACKED") {
        for (const item of items) {
          db.prepare("UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?").run(
            item.quantity,
            item.product_id
          );
        }
      }

      const nextPaymentStatus = order.payment_status === "PAID" ? "REFUND_PENDING" : "CANCELLED";
      db.prepare(
        `UPDATE orders
         SET status = 'CANCELLED', payment_status = ?, cancellation_reason = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(nextPaymentStatus, reason, order.id);

      db.prepare(
        "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'CANCELLED', ?)"
      ).run(crypto.randomUUID(), order.id, `Cancelled by customer: ${reason}`);

      addNotification(
        req.user!.userId,
        order.id,
        `Order ${order.order_number} Cancelled`,
        nextPaymentStatus === "REFUND_PENDING"
          ? "Order cancelled. Refund has been queued for processing."
          : "Your order has been cancelled."
      );
    });

    cancelTx();
    res.json(getOrderWithDetails(order.id));
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/orders/:id/return", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const { reason } = z
      .object({ reason: z.string().trim().min(5, "Please describe the reason for return").max(400) })
      .parse(req.body);

    const order = db
      .prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user!.userId) as
      | { id: string; order_number: string; status: string }
      | undefined;

    if (!order) throw new HttpError(404, "Order not found");
    if (order.status !== "DELIVERED") {
      throw new HttpError(400, "Returns can only be requested after delivery");
    }

    const retTx = db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET status = 'RETURN_REQUESTED', return_reason = ?, return_status = 'REQUESTED', updated_at = datetime('now')
         WHERE id = ?`
      ).run(reason, order.id);

      db.prepare(
        "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'RETURN_REQUESTED', ?)"
      ).run(crypto.randomUUID(), order.id, `Return requested: ${reason}`);

      addNotification(
        req.user!.userId,
        order.id,
        `Return Requested (${order.order_number})`,
        "Your return request is under review by our operations team."
      );
    });

    retTx();
    res.json(getOrderWithDetails(order.id));
  } catch (err) {
    next(err);
  }
});

// ---------- NOTIFICATIONS & SUPPORT ----------
apiRouter.get("/notifications", requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30")
    .all(req.user!.userId);
  res.json(rows);
});

apiRouter.post("/notifications/read", requireAuth, (req: AuthRequest, res) => {
  db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(req.user!.userId);
  res.json({ success: true });
});

apiRouter.get("/support/tickets", requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare("SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC")
    .all(req.user!.userId);
  res.json(rows);
});

apiRouter.post("/support/tickets", requireAuth, (req: AuthRequest, res, next) => {
  try {
    const data = z
      .object({
        subject: z.string().trim().min(4, "Subject is required").max(120),
        category: z.string().trim().min(2).max(50).default("Order Inquiry"),
        message: z.string().trim().min(10, "Please describe your issue in detail").max(1000),
      })
      .parse(req.body);

    const id = crypto.randomUUID();
    db.prepare(
      "INSERT INTO support_tickets (id, user_id, subject, category, message) VALUES (?, ?, ?, ?, ?)"
    ).run(id, req.user!.userId, data.subject, data.category, data.message);

    res.status(201).json(db.prepare("SELECT * FROM support_tickets WHERE id = ?").get(id));
  } catch (err) {
    next(err);
  }
});

// ---------- ADMIN DASHBOARD ROUTES ----------
const adminProductSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(1200),
  category: z.string().trim().min(2).max(60),
  image_url: z.string().trim().min(1),
  mrp: z.number().positive(),
  discount_percent: z.number().min(0).max(90),
  stock: z.number().int().min(0).max(100000),
  is_featured: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
  specs: z.string().trim().max(300).optional().default(""),
});

apiRouter.get("/admin/products", requireAuth, requireAdmin, (_req, res) => {
  const products = db
    .prepare(
      `SELECT p.*,
              COALESCE(ROUND(AVG(r.rating), 1), 0) AS average_rating,
              COUNT(r.id) AS review_count
       FROM products p
       LEFT JOIN reviews r ON r.product_id = p.id
       GROUP BY p.id
       ORDER BY p.created_at DESC`
    )
    .all();
  res.json(products);
});

apiRouter.post("/admin/products", requireAuth, requireAdmin, (req, res, next) => {
  try {
    const data = adminProductSchema.parse(req.body);
    const safeImageUrl = sanitizeImageUrl(data.image_url);
    const sellingPrice = Number((data.mrp * (1 - data.discount_percent / 100)).toFixed(2));
    const id = crypto.randomUUID();

    db.prepare(
      `INSERT INTO products (
        id, name, description, category, image_url, mrp, discount_percent, selling_price, stock, is_featured, is_active, specs
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      data.name,
      data.description,
      data.category,
      safeImageUrl,
      data.mrp,
      data.discount_percent,
      sellingPrice,
      data.stock,
      data.is_featured ? 1 : 0,
      data.is_active ? 1 : 0,
      data.specs
    );

    res.status(201).json(db.prepare("SELECT * FROM products WHERE id = ?").get(id));
  } catch (err) {
    next(err);
  }
});

apiRouter.patch("/admin/products/:id", requireAuth, requireAdmin, (req, res, next) => {
  try {
    const existing = db.prepare("SELECT * FROM products WHERE id = ?").get(req.params.id);
    if (!existing) throw new HttpError(404, "Product not found");

    const data = adminProductSchema.parse(req.body);
    const safeImageUrl = sanitizeImageUrl(data.image_url);
    const sellingPrice = Number((data.mrp * (1 - data.discount_percent / 100)).toFixed(2));

    db.prepare(
      `UPDATE products
       SET name = ?, description = ?, category = ?, image_url = ?, mrp = ?, discount_percent = ?,
           selling_price = ?, stock = ?, is_featured = ?, is_active = ?, specs = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.name,
      data.description,
      data.category,
      safeImageUrl,
      data.mrp,
      data.discount_percent,
      sellingPrice,
      data.stock,
      data.is_featured ? 1 : 0,
      data.is_active ? 1 : 0,
      data.specs,
      req.params.id
    );

    res.json(db.prepare("SELECT * FROM products WHERE id = ?").get(req.params.id));
  } catch (err) {
    next(err);
  }
});

apiRouter.delete("/admin/products/:id", requireAuth, requireAdmin, (req, res, next) => {
  try {
    const hasOrders = db
      .prepare("SELECT id FROM order_items WHERE product_id = ? LIMIT 1")
      .get(req.params.id);

    if (hasOrders) {
      db.prepare("UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ?").run(
        req.params.id
      );
      res.json({ deleted: true, archived: true });
      return;
    }

    const result = db.prepare("DELETE FROM products WHERE id = ?").run(req.params.id);
    if (result.changes === 0) throw new HttpError(404, "Product not found");
    res.json({ deleted: true, archived: false });
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/admin/orders", requireAuth, requireAdmin, (_req, res) => {
  const rows = db.prepare("SELECT id FROM orders ORDER BY created_at DESC").all() as Array<{ id: string }>;
  res.json(rows.map((o) => getOrderWithDetails(o.id)));
});

apiRouter.patch("/admin/orders/:id/verify-payment", requireAuth, requireAdmin, (req, res, next) => {
  try {
    const { action, note } = z
      .object({
        action: z.enum(["APPROVE", "REJECT"]),
        note: z.string().trim().max(300).optional(),
      })
      .parse(req.body);

    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(req.params.id) as
      | { id: string; user_id: string; order_number: string; status: string; upi_utr: string | null }
      | undefined;
    if (!order) throw new HttpError(404, "Order not found");
    if (order.status !== "PENDING_VERIFICATION" && order.status !== "PENDING_PAYMENT") {
      throw new HttpError(400, "Order is not awaiting payment verification");
    }

    const items = db
      .prepare("SELECT product_id, product_name, quantity FROM order_items WHERE order_id = ?")
      .all(order.id) as Array<{ product_id: string; product_name: string; quantity: number }>;

    const tx = db.transaction(() => {
      if (action === "APPROVE") {
        for (const item of items) {
          const dec = db
            .prepare("UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ? AND stock >= ?")
            .run(item.quantity, item.product_id, item.quantity);
          if (dec.changes === 0) {
            throw new HttpError(409, `Insufficient stock for ${item.product_name}`);
          }
        }
        db.prepare(
          "UPDATE orders SET payment_status = 'PAID', status = 'CONFIRMED', updated_at = datetime('now') WHERE id = ?"
        ).run(order.id);
        db.prepare(
          "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'CONFIRMED', ?)"
        ).run(
          crypto.randomUUID(),
          order.id,
          note || `UPI payment (${order.upi_utr || "UTR"}) verified by admin. Order confirmed.`
        );
        addNotification(
          order.user_id,
          order.id,
          `Payment Verified (${order.order_number})`,
          "Your UPI payment has been verified and your order is confirmed for dispatch."
        );
      } else {
        db.prepare(
          "UPDATE orders SET payment_status = 'FAILED', status = 'CANCELLED', cancellation_reason = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(note || "UPI transaction could not be verified", order.id);
        db.prepare(
          "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'CANCELLED', ?)"
        ).run(
          crypto.randomUUID(),
          order.id,
          note || "UPI payment could not be verified. Order cancelled."
        );
        addNotification(
          order.user_id,
          order.id,
          `Payment Verification Failed (${order.order_number})`,
          note || "We could not verify the UPI reference submitted. Please place a new order."
        );
      }
    });

    tx();
    res.json(getOrderWithDetails(order.id));
  } catch (err) {
    next(err);
  }
});

apiRouter.patch("/admin/orders/:id/status", requireAuth, requireAdmin, (req, res, next) => {
  try {
    const { status, note } = z
      .object({
        status: z.enum(VALID_ORDER_STATUSES),
        note: z.string().trim().min(2).max(300).optional(),
      })
      .parse(req.body);

    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(req.params.id) as
      | { id: string; user_id: string; order_number: string; payment_method: string; status: string }
      | undefined;
    if (!order) throw new HttpError(404, "Order not found");

    const defaultNoteMap: Record<string, string> = {
      CONFIRMED: "Order confirmed and queued for fulfillment.",
      PACKED: "Items quality-checked and packed at fulfillment center.",
      SHIPPED: "Package handed over to logistics carrier.",
      OUT_FOR_DELIVERY: "Courier partner is out for delivery to your address.",
      DELIVERED: "Package delivered successfully.",
      CANCELLED: "Order cancelled by administrator.",
    };

    const tx = db.transaction(() => {
      const nextPaymentStatus =
        status === "DELIVERED" && order.payment_method === "COD" ? ", payment_status = 'PAID'" : "";
      db.prepare(`UPDATE orders SET status = ? ${nextPaymentStatus}, updated_at = datetime('now') WHERE id = ?`).run(
        status,
        order.id
      );

      const eventNote = note || defaultNoteMap[status] || `Status updated to ${status}`;
      db.prepare("INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, ?, ?)").run(
        crypto.randomUUID(),
        order.id,
        status,
        eventNote
      );

      addNotification(
        order.user_id,
        order.id,
        `Delivery Update: ${order.order_number}`,
        `${status.replaceAll("_", " ")} — ${eventNote}`
      );
    });

    tx();
    res.json(getOrderWithDetails(order.id));
  } catch (err) {
    next(err);
  }
});

apiRouter.patch("/admin/orders/:id/return", requireAuth, requireAdmin, (req, res, next) => {
  try {
    const { action, note } = z
      .object({
        action: z.enum(["APPROVE", "REJECT", "REFUND"]),
        note: z.string().trim().max(300).optional(),
      })
      .parse(req.body);

    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(req.params.id) as
      | { id: string; user_id: string; order_number: string; status: string }
      | undefined;
    if (!order) throw new HttpError(404, "Order not found");

    const items = db
      .prepare("SELECT product_id, quantity FROM order_items WHERE order_id = ?")
      .all(order.id) as Array<{ product_id: string; quantity: number }>;

    const tx = db.transaction(() => {
      if (action === "APPROVE") {
        for (const item of items) {
          db.prepare("UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?").run(
            item.quantity,
            item.product_id
          );
        }
        db.prepare(
          "UPDATE orders SET status = 'RETURNED', return_status = 'APPROVED', updated_at = datetime('now') WHERE id = ?"
        ).run(order.id);
        db.prepare(
          "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'RETURNED', ?)"
        ).run(crypto.randomUUID(), order.id, note || "Return approved and inventory restocked.");
        addNotification(
          order.user_id,
          order.id,
          `Return Approved (${order.order_number})`,
          "Your return has been approved and pickup/restock completed."
        );
      } else if (action === "REFUND") {
        db.prepare(
          "UPDATE orders SET status = 'RETURNED', return_status = 'REFUNDED', payment_status = 'REFUNDED', updated_at = datetime('now') WHERE id = ?"
        ).run(order.id);
        db.prepare(
          "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'RETURNED', ?)"
        ).run(crypto.randomUUID(), order.id, note || "Refund processed to original payment method.");
        addNotification(
          order.user_id,
          order.id,
          `Refund Processed (${order.order_number})`,
          "Your refund has been initiated and will reflect within 3–5 business days."
        );
      } else {
        db.prepare(
          "UPDATE orders SET status = 'DELIVERED', return_status = 'REJECTED', updated_at = datetime('now') WHERE id = ?"
        ).run(order.id);
        db.prepare(
          "INSERT INTO order_tracking_events (id, order_id, status, note) VALUES (?, ?, 'DELIVERED', ?)"
        ).run(crypto.randomUUID(), order.id, note || "Return request declined after review.");
        addNotification(
          order.user_id,
          order.id,
          `Return Request Update (${order.order_number})`,
          note || "Your return request could not be approved."
        );
      }
    });

    tx();
    res.json(getOrderWithDetails(order.id));
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/admin/customers", requireAuth, requireAdmin, (_req, res) => {
  const customers = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.created_at,
              COUNT(o.id) AS order_count,
              COALESCE(SUM(CASE WHEN o.status != 'CANCELLED' THEN o.total_amount ELSE 0 END), 0) AS total_spent,
              MAX(o.created_at) AS last_order_at
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.id
       WHERE u.role = 'CUSTOMER'
       GROUP BY u.id
       ORDER BY total_spent DESC, u.created_at DESC`
    )
    .all();
  res.json(customers);
});

apiRouter.get("/admin/reports", requireAuth, requireAdmin, (_req, res) => {
  const salesSummary = db
    .prepare(
      `SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(CASE WHEN status NOT IN ('CANCELLED', 'PENDING_PAYMENT', 'PENDING_VERIFICATION') THEN total_amount ELSE 0 END), 0) AS total_revenue,
        COALESCE(AVG(CASE WHEN status NOT IN ('CANCELLED', 'PENDING_PAYMENT', 'PENDING_VERIFICATION') THEN total_amount END), 0) AS average_order_value,
        SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END) AS delivered_orders,
        SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_orders,
        SUM(CASE WHEN status = 'RETURN_REQUESTED' THEN 1 ELSE 0 END) AS pending_returns,
        SUM(CASE WHEN status = 'PENDING_VERIFICATION' THEN 1 ELSE 0 END) AS pending_verifications
       FROM orders`
    )
    .get();

  const salesByCategory = db
    .prepare(
      `SELECT p.category,
              COALESCE(SUM(oi.quantity), 0) AS units_sold,
              COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       WHERE o.status NOT IN ('CANCELLED', 'PENDING_PAYMENT')
       GROUP BY p.category
       ORDER BY revenue DESC`
    )
    .all();

  const paymentBreakdown = db
    .prepare(
      `SELECT payment_method,
              COUNT(*) AS order_count,
              COALESCE(SUM(total_amount), 0) AS volume
       FROM orders
       WHERE status != 'CANCELLED'
       GROUP BY payment_method`
    )
    .all();

  const lowStockProducts = db
    .prepare("SELECT id, name, category, stock, selling_price FROM products WHERE is_active = 1 AND stock <= 5 ORDER BY stock ASC")
    .all();

  const inventoryStats = db
    .prepare(
      `SELECT COUNT(*) AS active_skus,
              COALESCE(SUM(stock), 0) AS total_units,
              COALESCE(SUM(stock * selling_price), 0) AS inventory_value,
              SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) AS out_of_stock_count
       FROM products WHERE is_active = 1`
    )
    .get();

  res.json({
    salesSummary,
    salesByCategory,
    paymentBreakdown,
    lowStockProducts,
    inventoryStats,
  });
});

apiRouter.get("/admin/tickets", requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT t.*, u.name AS customer_name, u.email AS customer_email
       FROM support_tickets t
       JOIN users u ON u.id = t.user_id
       ORDER BY CASE t.status WHEN 'OPEN' THEN 0 WHEN 'IN_PROGRESS' THEN 1 ELSE 2 END, t.created_at DESC`
    )
    .all();
  res.json(rows);
});

apiRouter.patch("/admin/tickets/:id", requireAuth, requireAdmin, (req, res, next) => {
  try {
    const data = z
      .object({
        status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
        admin_reply: z.string().trim().max(1000).optional(),
      })
      .parse(req.body);

    const existing = db.prepare("SELECT * FROM support_tickets WHERE id = ?").get(req.params.id) as
      | { id: string; user_id: string; subject: string }
      | undefined;
    if (!existing) throw new HttpError(404, "Support ticket not found");

    db.prepare(
      "UPDATE support_tickets SET status = ?, admin_reply = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(data.status, data.admin_reply || null, req.params.id);

    if (data.admin_reply) {
      addNotification(
        existing.user_id,
        null,
        `Support Reply: ${existing.subject}`,
        data.admin_reply
      );
    }

    res.json(db.prepare("SELECT * FROM support_tickets WHERE id = ?").get(req.params.id));
  } catch (err) {
    next(err);
  }
});

// Error handler
apiRouter.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      message: err.issues[0]?.message || "Validation error",
      issues: err.issues,
    });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ message: err.message, code: err.code });
    return;
  }
  console.error("API error:", err);
  res.status(500).json({ message: "An unexpected server error occurred" });
});
