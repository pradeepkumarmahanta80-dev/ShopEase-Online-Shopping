export type UserRole = "CUSTOMER" | "ADMIN";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  created_at?: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  category: string;
  image_url: string;
  mrp: number;
  discount_percent: number;
  selling_price: number;
  stock: number;
  is_featured: number;
  is_active: number;
  specs: string;
  average_rating: number;
  review_count: number;
  created_at?: string;
}

export interface Review {
  id: string;
  product_id: string;
  author_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface ProductDetail extends Product {
  reviews: Review[];
}

export interface CartItem {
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
}

export interface CartSummary {
  items: CartItem[];
  subtotal: number;
  totalSavings: number;
  deliveryFee: number;
  grandTotal: number;
}

export interface Address {
  id: string;
  user_id: string;
  label: string;
  full_name: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  is_default: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  product_image: string;
  unit_price: number;
  mrp: number;
  quantity: number;
}

export interface OrderTrackingEvent {
  id: string;
  order_id: string;
  status: string;
  note: string;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  user_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  shipping_address: string;
  subtotal: number;
  total_savings: number;
  delivery_fee: number;
  total_amount: number;
  payment_method: "COD" | "UPI" | "RAZORPAY_GATEWAY";
  payment_status: string;
  status: string;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  upi_utr?: string | null;
  cancellation_reason?: string | null;
  return_reason?: string | null;
  return_status?: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  trackingEvents: OrderTrackingEvent[];
}

export interface NotificationItem {
  id: string;
  user_id: string;
  order_id: string | null;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  subject: string;
  category: string;
  message: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  admin_reply: string | null;
  created_at: string;
  updated_at: string;
  customer_name?: string;
  customer_email?: string;
}

export interface PaymentConfig {
  razorpayEnabled: boolean;
  razorpayKeyId: string | null;
  upiVpaConfigured: boolean;
  upiVpa: string;
  merchantName: string;
}

export interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  created_at: string;
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
}

export interface AdminReport {
  salesSummary: {
    total_orders: number;
    total_revenue: number;
    average_order_value: number;
    delivered_orders: number;
    cancelled_orders: number;
    pending_returns: number;
    pending_verifications: number;
  };
  salesByCategory: Array<{
    category: string;
    units_sold: number;
    revenue: number;
  }>;
  paymentBreakdown: Array<{
    payment_method: string;
    order_count: number;
    volume: number;
  }>;
  lowStockProducts: Array<{
    id: string;
    name: string;
    category: string;
    stock: number;
    selling_price: number;
  }>;
  inventoryStats: {
    active_skus: number;
    total_units: number;
    inventory_value: number;
    out_of_stock_count: number;
  };
}
