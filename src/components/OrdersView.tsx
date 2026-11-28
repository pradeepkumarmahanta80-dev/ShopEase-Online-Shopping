import { useState } from "react";
import { Bell, CheckCircle2, Package, RotateCcw, Truck, XCircle } from "lucide-react";
import { apiRequest, formatDateTime, formatINR, formatOrderStatus } from "../lib/api";
import type { NotificationItem, Order, User } from "../types";
import { ProductArtwork } from "./ProductArtwork";

interface OrdersViewProps {
  user: User | null;
  orders: Order[];
  notifications: NotificationItem[];
  onRequireAuth: () => void;
  onRefreshOrders: () => Promise<void>;
  onMarkNotificationsRead: () => Promise<void>;
  onBrowseShop: () => void;
}

const TRACKING_STEPS = ["CONFIRMED", "PACKED", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];

export function OrdersView({
  user,
  orders,
  notifications,
  onRequireAuth,
  onRefreshOrders,
  onMarkNotificationsRead,
  onBrowseShop,
}: OrdersViewProps) {
  const [activeActionOrderId, setActiveActionOrderId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<"CANCEL" | "RETURN" | "UPI_UTR" | null>(null);
  const [reasonInput, setReasonInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
          <Package className="w-6 h-6" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">Sign in to track your orders</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          View order history, live shipment tracking milestones, delivery alerts, cancellations, and returns.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-6 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  const openActionForm = (orderId: string, type: "CANCEL" | "RETURN" | "UPI_UTR") => {
    setActiveActionOrderId(orderId);
    setActionType(type);
    setReasonInput("");
    setActionError(null);
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActionOrderId || !actionType) return;
    setSubmitting(true);
    setActionError(null);
    try {
      if (actionType === "CANCEL") {
        await apiRequest(`/orders/${activeActionOrderId}/cancel`, {
          method: "POST",
          body: JSON.stringify({ reason: reasonInput }),
        });
      } else if (actionType === "RETURN") {
        await apiRequest(`/orders/${activeActionOrderId}/return`, {
          method: "POST",
          body: JSON.stringify({ reason: reasonInput }),
        });
      } else if (actionType === "UPI_UTR") {
        await apiRequest(`/orders/${activeActionOrderId}/submit-upi-ref`, {
          method: "POST",
          body: JSON.stringify({ utr: reasonInput }),
        });
      }
      setActiveActionOrderId(null);
      setActionType(null);
      await onRefreshOrders();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Orders &amp; Live Tracking</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track live dispatch updates, manage cancellations, or request returns.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRefreshOrders()}
          className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Refresh Status
        </button>
      </div>

      {/* Delivery Notifications Feed */}
      {notifications.length > 0 && (
        <section className="border border-slate-200 rounded-xl bg-slate-50 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Delivery Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ""}
              </h2>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => onMarkNotificationsRead()}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg max-h-56 overflow-y-auto">
            {notifications.slice(0, 6).map((note) => (
              <div key={note.id} className="p-3.5 flex items-start justify-between gap-4">
                <div>
                  <p className={`text-xs font-semibold ${note.is_read === 0 ? "text-blue-700" : "text-slate-900"}`}>
                    {note.title}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{note.message}</p>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                  {formatDateTime(note.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Orders List */}
      {orders.length === 0 ? (
        <div className="border border-slate-200 rounded-xl p-12 text-center bg-slate-50 space-y-3">
          <p className="text-base font-semibold text-slate-900">No orders placed yet</p>
          <p className="text-sm text-slate-500">
            Your confirmed orders, live shipment timelines, and digital receipts will appear here.
          </p>
          <button
            type="button"
            onClick={onBrowseShop}
            className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
          >
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const currentStepIdx = TRACKING_STEPS.indexOf(order.status);
            const canCancel = ["PENDING_PAYMENT", "PENDING_VERIFICATION", "CONFIRMED", "PACKED"].includes(
              order.status
            );
            const canReturn = order.status === "DELIVERED";
            const needsUtr = order.payment_method === "UPI" && order.status === "PENDING_PAYMENT";

            return (
              <article
                key={order.id}
                className="border border-slate-200 rounded-xl bg-white overflow-hidden"
              >
                {/* Header Metadata */}
                <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="font-mono font-bold text-sm text-slate-900">
                      {order.order_number}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Placed {formatDateTime(order.created_at)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{order.payment_method} ({order.payment_status})</span>
                  </div>

                  <div className="flex items-center gap-4">
                    <span
                      className={`text-xs font-bold ${
                        order.status === "CANCELLED"
                          ? "text-red-600"
                          : order.status === "DELIVERED"
                            ? "text-emerald-700"
                            : "text-blue-700"
                      }`}
                    >
                      {formatOrderStatus(order.status)}
                    </span>
                    <span className="text-base font-bold text-slate-900 tabular-nums">
                      {formatINR(order.total_amount)}
                    </span>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Live Step Progress Bar for Active / Completed Orders */}
                  {currentStepIdx >= 0 && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-5 gap-2">
                        {TRACKING_STEPS.map((step, idx) => {
                          const completed = idx <= currentStepIdx;
                          return (
                            <div key={step} className="space-y-1.5">
                              <div
                                className={`h-1.5 rounded-full ${
                                  completed ? "bg-blue-600" : "bg-slate-200"
                                }`}
                              />
                              <p
                                className={`text-[11px] font-semibold truncate ${
                                  completed ? "text-blue-700" : "text-slate-400"
                                }`}
                              >
                                {formatOrderStatus(step)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Items & Shipping Info */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 space-y-3">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex items-center gap-3.5">
                          <div className="w-14 h-14 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden shrink-0">
                            <ProductArtwork src={item.product_image} alt={item.product_name} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {item.product_name}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              Qty {item.quantity} × {formatINR(item.unit_price)}
                            </p>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 tabular-nums">
                            {formatINR(item.unit_price * item.quantity)}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-6 space-y-3 text-xs text-slate-600">
                      <div>
                        <p className="font-semibold text-slate-900">Delivery Address</p>
                        <p className="mt-0.5">
                          {order.customer_name} · {order.customer_phone}
                        </p>
                        <p className="mt-0.5">{order.shipping_address}</p>
                      </div>

                      <div>
                        <p className="font-semibold text-slate-900 mb-1.5 flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-blue-600" />
                          Tracking Log
                        </p>
                        <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                          {order.trackingEvents.map((ev) => (
                            <div key={ev.id} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />
                              <div>
                                <p className="font-semibold text-slate-800">
                                  {formatOrderStatus(ev.status)} · {formatDateTime(ev.created_at)}
                                </p>
                                <p className="text-slate-500">{ev.note}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Cancellation / Return / UTR Actions */}
                  {(canCancel || canReturn || needsUtr) && (
                    <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                      {needsUtr && (
                        <button
                          type="button"
                          onClick={() => openActionForm(order.id, "UPI_UTR")}
                          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                        >
                          Submit UPI UTR Reference
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => openActionForm(order.id, "CANCEL")}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel Order
                        </button>
                      )}
                      {canReturn && (
                        <button
                          type="button"
                          onClick={() => openActionForm(order.id, "RETURN")}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Request Return
                        </button>
                      )}
                    </div>
                  )}

                  {/* Inline Action Form */}
                  {activeActionOrderId === order.id && actionType && (
                    <form
                      onSubmit={handleActionSubmit}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                    >
                      <label className="text-xs font-semibold text-slate-800 block">
                        {actionType === "CANCEL"
                          ? "Reason for Cancellation"
                          : actionType === "RETURN"
                            ? "Reason for Return Request"
                            : "Enter 10–24 character UPI UTR Reference"}
                      </label>
                      <input
                        type="text"
                        required
                        minLength={actionType === "UPI_UTR" ? 10 : 3}
                        value={reasonInput}
                        onChange={(e) => setReasonInput(e.target.value)}
                        placeholder={
                          actionType === "UPI_UTR"
                            ? "e.g., 432819045612"
                            : "Please share a brief reason..."
                        }
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      {actionError && <p className="text-xs text-red-600 font-medium">{actionError}</p>}
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                        >
                          {submitting ? "Saving..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveActionOrderId(null);
                            setActionType(null);
                          }}
                          className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-white cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
