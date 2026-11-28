import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Lock, ShieldAlert, Smartphone, Truck, X } from "lucide-react";
import { apiRequest, formatINR } from "../lib/api";
import type { Address, CartSummary, Order, PaymentConfig, Product, User } from "../types";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

interface CheckoutModalProps {
  open: boolean;
  user: User | null;
  cart: CartSummary;
  buyNowProduct: { product: Product; quantity: number } | null;
  addresses: Address[];
  onClose: () => void;
  onOrderCompleted: (order: Order) => void;
  onNavigateToOrders: () => void;
}

type PaymentOption = "COD" | "UPI" | "RAZORPAY_GATEWAY";

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutModal({
  open,
  user,
  cart,
  buyNowProduct,
  addresses,
  onClose,
  onOrderCompleted,
  onNavigateToOrders,
}: CheckoutModalProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [saveAddress, setSaveAddress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentOption>("COD");
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Post-checkout states
  const [pendingUpiState, setPendingUpiState] = useState<{
    order: Order;
    upiDeepLink: string;
    upiVpa: string;
  } | null>(null);
  const [utrInput, setUtrInput] = useState("");
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPendingUpiState(null);
    setConfirmedOrder(null);
    setUtrInput("");

    apiRequest<PaymentConfig>("/payment/config")
      .then(setPaymentConfig)
      .catch(() => {});

    const defAddr = addresses.find((a) => a.is_default === 1) || addresses[0];
    if (defAddr) {
      setCustomerName(defAddr.full_name);
      setCustomerPhone(defAddr.phone);
      setStreet(defAddr.street);
      setCity(defAddr.city);
      setStateName(defAddr.state);
      setPincode(defAddr.pincode);
    } else if (user) {
      setCustomerName(user.name);
      setCustomerPhone(user.phone);
    }
    if (user) {
      setCustomerEmail(user.email);
    }
  }, [open, user, addresses]);

  if (!open) return null;

  const itemsToCheckout = buyNowProduct
    ? [
        {
          product_id: buyNowProduct.product.id,
          name: buyNowProduct.product.name,
          quantity: buyNowProduct.quantity,
          selling_price: buyNowProduct.product.selling_price,
          mrp: buyNowProduct.product.mrp,
        },
      ]
    : cart.items;

  const subtotal = itemsToCheckout.reduce((sum, i) => sum + i.selling_price * i.quantity, 0);
  const mrpTotal = itemsToCheckout.reduce((sum, i) => sum + i.mrp * i.quantity, 0);
  const savings = Math.max(0, mrpTotal - subtotal);
  const deliveryFee = subtotal === 0 || subtotal >= 999 ? 0 : 49;
  const grandTotal = subtotal + deliveryFee;

  const applySavedAddress = (addr: Address) => {
    setCustomerName(addr.full_name);
    setCustomerPhone(addr.phone);
    setStreet(addr.street);
    setCity(addr.city);
    setStateName(addr.state);
    setPincode(addr.pincode);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await apiRequest<{
        gatewayRequired: boolean;
        upiIntentRequired: boolean;
        upiDeepLink?: string;
        upiVpa?: string;
        razorpayOrderId?: string;
        amountPaise?: number;
        currency?: string;
        keyId?: string;
        order: Order;
      }>("/orders/checkout", {
        method: "POST",
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          street,
          city,
          state: stateName,
          pincode,
          paymentMethod,
          saveAddress,
          buyNowItem: buyNowProduct
            ? { productId: buyNowProduct.product.id, quantity: buyNowProduct.quantity }
            : undefined,
        }),
      });

      if (resp.upiIntentRequired && resp.upiDeepLink && resp.upiVpa) {
        setPendingUpiState({
          order: resp.order,
          upiDeepLink: resp.upiDeepLink,
          upiVpa: resp.upiVpa,
        });
        setSubmitting(false);
        return;
      }

      if (resp.gatewayRequired && resp.razorpayOrderId && resp.keyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setError("Could not load Razorpay Checkout SDK. Please check your network connection.");
          setSubmitting(false);
          return;
        }

        const rzp = new window.Razorpay({
          key: resp.keyId,
          amount: resp.amountPaise,
          currency: resp.currency || "INR",
          name: "ShopEase",
          description: `Order ${resp.order.order_number}`,
          order_id: resp.razorpayOrderId,
          prefill: {
            name: customerName,
            email: customerEmail,
            contact: customerPhone,
          },
          theme: { color: "#2563eb" },
          handler: async (paymentResp: Record<string, unknown>) => {
            try {
              const verifiedOrder = await apiRequest<Order>("/orders/verify-razorpay", {
                method: "POST",
                body: JSON.stringify({
                  orderId: resp.order.id,
                  razorpayOrderId: paymentResp.razorpay_order_id,
                  razorpayPaymentId: paymentResp.razorpay_payment_id,
                  razorpaySignature: paymentResp.razorpay_signature,
                }),
              });
              setConfirmedOrder(verifiedOrder);
              onOrderCompleted(verifiedOrder);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Payment verification failed");
            } finally {
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => {
              setError("Payment window closed before completion. Your order remains unpaid.");
              setSubmitting(false);
            },
          },
        });

        rzp.on("payment.failed", (failure: Record<string, unknown>) => {
          const errObj = failure.error as { description?: string } | undefined;
          setError(errObj?.description || "Payment was declined by the gateway.");
          setSubmitting(false);
        });

        rzp.open();
        return;
      }

      // Cash on Delivery confirmed
      setConfirmedOrder(resp.order);
      onOrderCompleted(resp.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      if (paymentMethod !== "RAZORPAY_GATEWAY") {
        setSubmitting(false);
      }
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUpiState) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await apiRequest<Order>(`/orders/${pendingUpiState.order.id}/submit-upi-ref`, {
        method: "POST",
        body: JSON.stringify({ utr: utrInput }),
      });
      setConfirmedOrder(updated);
      setPendingUpiState(null);
      onOrderCompleted(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit UTR reference");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Secure Checkout</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step 3: Confirmation Screen */}
        {confirmedOrder ? (
          <div className="p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                  {confirmedOrder.status === "PENDING_VERIFICATION"
                    ? "Order Placed · Payment Verification Pending"
                    : "Order Confirmed"}
                </p>
                <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                  Thank you, {confirmedOrder.customer_name}
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Order <span className="font-mono font-semibold text-slate-900">{confirmedOrder.order_number}</span>{" "}
                  has been recorded for delivery to {confirmedOrder.shipping_address}.
                </p>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Payment Method</span>
                <span className="font-semibold text-slate-900">
                  {confirmedOrder.payment_method === "COD"
                    ? "Cash on Delivery"
                    : confirmedOrder.payment_method === "UPI"
                      ? `UPI (UTR: ${confirmedOrder.upi_utr || "Submitted"})`
                      : "Razorpay Secure Gateway"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Payment Status</span>
                <span className="font-semibold text-slate-900">{confirmedOrder.payment_status}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 pt-2 border-t border-slate-200 tabular-nums">
                <span>Total Amount</span>
                <span>{formatINR(confirmedOrder.total_amount)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToOrders();
                }}
                className="px-6 py-3 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
              >
                Track Order &amp; History
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-3 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        ) : pendingUpiState ? (
          /* Step 2B: UPI Payment Intent & UTR Submission (Honest verification) */
          <form onSubmit={handleSubmitUtr} className="p-6 sm:p-8 space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                UPI Payment Verification
              </p>
              <h3 className="text-xl font-bold text-slate-900">
                Complete {formatINR(pendingUpiState.order.total_amount)} via UPI
              </h3>
              <p className="text-sm text-slate-600">
                Order <span className="font-mono font-semibold">{pendingUpiState.order.order_number}</span> is reserved. Pay to the merchant UPI ID below using your UPI app, then submit your 12-digit UTR reference for verification.
              </p>
            </div>

            <div className="border border-blue-200 bg-blue-50/60 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500">Merchant UPI ID</p>
                  <p className="text-base font-mono font-semibold text-slate-900">{pendingUpiState.upiVpa}</p>
                </div>
                <a
                  href={pendingUpiState.upiDeepLink}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 whitespace-nowrap"
                >
                  Open UPI App
                </a>
              </div>
              <p className="text-xs text-slate-600">
                Amount Payable: <span className="font-bold tabular-nums">{formatINR(pendingUpiState.order.total_amount)}</span> · Order Ref:{" "}
                <span className="font-mono">{pendingUpiState.order.order_number}</span>
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="upi-utr" className="text-xs font-semibold text-slate-700 block">
                UPI Transaction Reference / UTR Number (10–24 characters)
              </label>
              <input
                id="upi-utr"
                type="text"
                required
                minLength={10}
                maxLength={24}
                pattern="[A-Za-z0-9]{10,24}"
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                placeholder="e.g., 432819045612"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {error && <p className="text-sm text-red-600 font-medium">{error}</p>}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Submitting UTR..." : "Submit UTR for Verification"}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToOrders();
                }}
                className="px-5 py-3 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Pay Later in Orders
              </button>
            </div>
          </form>
        ) : (
          /* Step 1: Address & Payment Method Form */
          <form onSubmit={handlePlaceOrder} className="p-6 sm:p-8 space-y-7">
            {addresses.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Saved Addresses
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {addresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => applySavedAddress(addr)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-blue-600 bg-slate-50 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-bold text-blue-700">
                        {addr.label} · {addr.full_name}
                      </p>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                        {addr.street}, {addr.city}, {addr.state} - {addr.pincode}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-4">
              <h3 className="text-base font-bold text-slate-900">Delivery Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">10-Digit Mobile</label>
                  <input
                    type="tel"
                    required
                    pattern="[6-9][0-9]{9}"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-700">Email Address</label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-700">Street Address / Flat / Landmark</label>
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">City</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">State</label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">PIN Code</label>
                    <input
                      type="text"
                      required
                      pattern="[0-9]{6}"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="560001"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(e) => setSaveAddress(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                Save this delivery address to my profile
              </label>
            </div>

            {/* Payment Method Selection */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-slate-900">Payment Method</h3>

              <div className="grid grid-cols-1 gap-3">
                <label
                  className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === "COD"
                      ? "border-blue-600 bg-blue-50/50"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "COD"}
                    onChange={() => setPaymentMethod("COD")}
                    className="mt-1 text-blue-600"
                  />
                  <Truck className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Cash on Delivery (COD)</p>
                    <p className="text-xs text-slate-500">
                      Pay via cash or UPI at your doorstep upon delivery. Immediate order confirmation.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === "UPI"
                      ? "border-blue-600 bg-blue-50/50"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "UPI"}
                    onChange={() => setPaymentMethod("UPI")}
                    className="mt-1 text-blue-600"
                  />
                  <Smartphone className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">UPI Direct (GPay / PhonePe / Paytm)</p>
                    <p className="text-xs text-slate-500">
                      Generates a verified merchant UPI intent and submits your 12-digit UTR reference for verification.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === "RAZORPAY_GATEWAY"
                      ? "border-blue-600 bg-blue-50/50"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "RAZORPAY_GATEWAY"}
                    onChange={() => setPaymentMethod("RAZORPAY_GATEWAY")}
                    className="mt-1 text-blue-600"
                  />
                  <CreditCard className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      Secure Payment Gateway (Razorpay — Cards / Netbanking / Wallets)
                    </p>
                    <p className="text-xs text-slate-500">
                      Cryptographically signed server-side order verification via Razorpay Checkout.
                    </p>
                    {paymentConfig && !paymentConfig.razorpayEnabled && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-amber-700 font-medium">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        Server credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured yet.
                      </p>
                    )}
                  </div>
                </label>
              </div>
            </div>

            {/* Order Summary */}
            <div className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>
                  Items ({itemsToCheckout.reduce((s, i) => s + i.quantity, 0)})
                </span>
                <span className="font-medium text-slate-900">{formatINR(subtotal)}</span>
              </div>
              {savings > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount Savings</span>
                  <span>-{formatINR(savings)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Delivery</span>
                <span>{deliveryFee === 0 ? "Free" : formatINR(deliveryFee)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total Payable</span>
                <span>{formatINR(grandTotal)}</span>
              </div>
            </div>

            {error && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || itemsToCheckout.length === 0}
              className="w-full py-3.5 px-6 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting
                ? "Processing..."
                : paymentMethod === "COD"
                  ? `Confirm Order (${formatINR(grandTotal)})`
                  : paymentMethod === "UPI"
                    ? `Generate UPI Payment (${formatINR(grandTotal)})`
                    : `Pay via Razorpay (${formatINR(grandTotal)})`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
