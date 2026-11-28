import { useEffect, useState } from "react";
import {
  BarChart3,
  Check,
  Download,
  Lock,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  ShoppingCart,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { apiRequest, formatDateTime, formatINR, formatOrderStatus } from "../lib/api";
import type { AdminCustomer, AdminReport, Order, Product, SupportTicket, User } from "../types";

interface AdminDashboardProps {
  user: User | null;
  onAuthSuccess: (token: string, user: User) => void;
  onCatalogUpdated: () => Promise<void>;
}

type AdminTab = "products" | "orders" | "customers" | "reports" | "support";

const ORDER_STATUS_FLOW = [
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
];

export function AdminDashboard({ user, onAuthSuccess, onCatalogUpdated }: AdminDashboardProps) {
  const [bootstrapStatus, setBootstrapStatus] = useState<{
    envPasscodeConfigured: boolean;
    needsFirstRunSetup: boolean;
    adminClaimed: boolean;
  } | null>(null);

  // Admin auth forms
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>("products");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [report, setReport] = useState<AdminReport | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Product editor modal/panel
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [pName, setPName] = useState("");
  const [pCategory, setPCategory] = useState("Audio & Tech");
  const [pDescription, setPDescription] = useState("");
  const [pImageUrl, setPImageUrl] = useState(
    "/src/assets/images/product_wireless_headphones_1795836442651.jpg"
  );
  const [pMrp, setPMrp] = useState("4999");
  const [pDiscount, setPDiscount] = useState("15");
  const [pStock, setPStock] = useState("20");
  const [pSpecs, setPSpecs] = useState("");
  const [pFeatured, setPFeatured] = useState(false);
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);

  // Order status / reply inputs
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [trackingNoteMap, setTrackingNoteMap] = useState<Record<string, string>>({});
  const [ticketReplyMap, setTicketReplyMap] = useState<Record<string, string>>({});

  useEffect(() => {
    apiRequest<{
      envPasscodeConfigured: boolean;
      needsFirstRunSetup: boolean;
      adminClaimed: boolean;
    }>("/admin/bootstrap-status")
      .then(setBootstrapStatus)
      .catch(() => {});
  }, [user]);

  const loadAdminData = async () => {
    if (!user || user.role !== "ADMIN") return;
    setLoadingData(true);
    try {
      const [prods, ords, custs, rep, tix] = await Promise.all([
        apiRequest<Product[]>("/admin/products"),
        apiRequest<Order[]>("/admin/orders"),
        apiRequest<AdminCustomer[]>("/admin/customers"),
        apiRequest<AdminReport>("/admin/reports"),
        apiRequest<SupportTicket[]>("/admin/tickets"),
      ]);
      setProducts(prods);
      setOrders(ords);
      setCustomers(custs);
      setReport(rep);
      setTickets(tix);
    } catch {
      // handled gracefully
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (user?.role === "ADMIN") {
      loadAdminData();
    }
  }, [user]);

  const handleFirstRunClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const resp = await apiRequest<{ token: string; user: User }>("/admin/bootstrap", {
        method: "POST",
        body: JSON.stringify({
          name: adminName,
          email: adminEmail,
          phone: adminPhone,
          password: adminPassword,
        }),
      });
      onAuthSuccess(resp.token, resp.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Admin setup failed");
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const resp = await apiRequest<{ token: string; user: User }>("/admin/passcode-login", {
        method: "POST",
        body: JSON.stringify({ passcode }),
      });
      onAuthSuccess(resp.token, resp.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Invalid passcode");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const resp = await apiRequest<{ token: string; user: User }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      if (resp.user.role !== "ADMIN") {
        setAuthError("This account does not have Administrator privileges.");
        return;
      }
      onAuthSuccess(resp.token, resp.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setAuthLoading(false);
    }
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setPName("");
    setPCategory("Audio & Tech");
    setPDescription("");
    setPImageUrl("/src/assets/images/product_wireless_headphones_1795836442651.jpg");
    setPMrp("4999");
    setPDiscount("15");
    setPStock("20");
    setPSpecs("");
    setPFeatured(false);
    setProductFormError(null);
    setShowProductForm(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setPName(p.name);
    setPCategory(p.category);
    setPDescription(p.description);
    setPImageUrl(p.image_url);
    setPMrp(String(p.mrp));
    setPDiscount(String(p.discount_percent));
    setPStock(String(p.stock));
    setPSpecs(p.specs || "");
    setPFeatured(p.is_featured === 1);
    setProductFormError(null);
    setShowProductForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setProductFormError(null);
    try {
      const body = JSON.stringify({
        name: pName,
        category: pCategory,
        description: pDescription,
        image_url: pImageUrl,
        mrp: Number(pMrp),
        discount_percent: Number(pDiscount),
        stock: Number(pStock),
        specs: pSpecs,
        is_featured: pFeatured,
        is_active: true,
      });
      if (editingProduct) {
        await apiRequest(`/admin/products/${editingProduct.id}`, { method: "PATCH", body });
      } else {
        await apiRequest("/admin/products", { method: "POST", body });
      }
      setShowProductForm(false);
      await loadAdminData();
      await onCatalogUpdated();
    } catch (err) {
      setProductFormError(err instanceof Error ? err.message : "Failed to save product");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    await apiRequest(`/admin/products/${id}`, { method: "DELETE" });
    await loadAdminData();
    await onCatalogUpdated();
  };

  const handleOrderStatusUpdate = async (orderId: string, nextStatus: string) => {
    const note = trackingNoteMap[orderId]?.trim();
    await apiRequest(`/admin/orders/${orderId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus, note: note || undefined }),
    });
    setTrackingNoteMap((prev) => ({ ...prev, [orderId]: "" }));
    await loadAdminData();
  };

  const handleVerifyUpi = async (orderId: string, action: "APPROVE" | "REJECT") => {
    await apiRequest(`/admin/orders/${orderId}/verify-payment`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
    await loadAdminData();
  };

  const handleReturnDecision = async (orderId: string, action: "APPROVE" | "REJECT" | "REFUND") => {
    await apiRequest(`/admin/orders/${orderId}/return`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
    await loadAdminData();
  };

  const handleResolveTicket = async (
    ticketId: string,
    status: "OPEN" | "IN_PROGRESS" | "RESOLVED"
  ) => {
    await apiRequest(`/admin/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify({ status, admin_reply: ticketReplyMap[ticketId] || undefined }),
    });
    await loadAdminData();
  };

  const exportSalesCsv = () => {
    const headers = ["OrderNumber", "Customer", "Email", "PaymentMethod", "PaymentStatus", "Status", "TotalINR", "Date"];
    const rows = orders.map((o) => [
      o.order_number,
      `"${o.customer_name.replace(/"/g, '""')}"`,
      o.customer_email,
      o.payment_method,
      o.payment_status,
      o.status,
      o.total_amount.toFixed(2),
      o.created_at,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shopease-sales-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Non-admin gate
  if (!user || user.role !== "ADMIN") {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="border border-slate-200 rounded-2xl bg-white p-7 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                Operations Console
              </p>
              <h1 className="text-xl font-bold text-slate-900">
                {bootstrapStatus?.needsFirstRunSetup
                  ? "Claim Administrator Account"
                  : "Administrator Sign In"}
              </h1>
            </div>
          </div>

          {bootstrapStatus?.needsFirstRunSetup ? (
            <form onSubmit={handleFirstRunClaim} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                No administrator account has been set up yet. Claim the initial Admin console account below (this locks once claimed).
              </p>
              <input
                type="text"
                required
                placeholder="Admin Full Name"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                required
                placeholder="Admin Email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="tel"
                required
                pattern="[6-9][0-9]{9}"
                placeholder="10-Digit Mobile"
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Admin Password (min 8 chars)"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              {authError && <p className="text-xs text-red-600 font-medium">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
              >
                {authLoading ? "Claiming..." : "Create & Enter Admin Console"}
              </button>
            </form>
          ) : bootstrapStatus?.envPasscodeConfigured ? (
            <form onSubmit={handlePasscodeLogin} className="space-y-4">
              <p className="text-xs text-slate-600">
                Enter the server administrator passcode configured in your environment secrets.
              </p>
              <input
                type="password"
                required
                placeholder="Administrator Passcode"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              {authError && <p className="text-xs text-red-600 font-medium">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
              >
                {authLoading ? "Verifying..." : "Unlock Admin Console"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <input
                type="email"
                required
                placeholder="Admin Email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="password"
                required
                placeholder="Admin Password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              {authError && <p className="text-xs text-red-600 font-medium">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
              >
                {authLoading ? "Signing In..." : "Sign In to Admin Console"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const filteredOrders =
    statusFilter === "ALL" ? orders : orders.filter((o) => o.status === statusFilter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header & Tabs */}
      <div className="border-b border-slate-200 pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ShopEase Admin Operations</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage catalog inventory, order fulfillment, customer records, and sales reports.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              ["products", "Products", Package],
              ["orders", "Orders", ShoppingCart],
              ["customers", "Customers", Users],
              ["reports", "Reports", BarChart3],
              ["support", "Support", MessageSquare],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                tab === key ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {loadingData && (
        <p className="text-xs text-slate-500">Synchronizing live database records...</p>
      )}

      {/* PRODUCTS TAB */}
      {tab === "products" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Catalog Products ({products.length})</h2>
            <button
              type="button"
              onClick={openAddProduct}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          </div>

          {showProductForm && (
            <form
              onSubmit={handleSaveProduct}
              className="border border-blue-200 rounded-xl bg-blue-50/30 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  {editingProduct ? `Edit: ${editingProduct.name}` : "Add New Product"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Product Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Category</label>
                  <input
                    type="text"
                    required
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Image Asset Path / URL</label>
                  <input
                    type="text"
                    required
                    value={pImageUrl}
                    onChange={(e) => setPImageUrl(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">MRP (₹)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={pMrp}
                    onChange={(e) => setPMrp(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Discount (%)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={90}
                    value={pDiscount}
                    onChange={(e) => setPDiscount(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Stock Quantity</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3 space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Description</label>
                  <textarea
                    rows={2}
                    required
                    minLength={10}
                    value={pDescription}
                    onChange={(e) => setPDescription(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Key Specs (optional)</label>
                  <input
                    type="text"
                    value={pSpecs}
                    onChange={(e) => setPSpecs(e.target.value)}
                    placeholder="e.g., 45h Battery · USB-C"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pFeatured}
                      onChange={(e) => setPFeatured(e.target.checked)}
                    />
                    Featured on Home
                  </label>
                </div>
              </div>

              {productFormError && <p className="text-xs text-red-600 font-medium">{productFormError}</p>}

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                >
                  {savingProduct ? "Saving..." : editingProduct ? "Update Product" : "Create Product"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Selling Price</th>
                  <th className="py-3 px-4 text-right">Discount</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">{p.name}</td>
                    <td className="py-3 px-4 text-slate-600">{p.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatINR(p.selling_price)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-emerald-700">
                      {p.discount_percent}%
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                        p.stock <= 5 ? "text-red-600" : "text-slate-900"
                      }`}
                    >
                      {p.stock}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      {p.is_active === 1 ? "Active" : "Archived"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          aria-label={`Edit ${p.name}`}
                          className="p-1.5 rounded-md text-slate-600 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          aria-label={`Delete ${p.name}`}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ORDERS TAB */}
      {tab === "orders" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">Order Fulfillment ({filteredOrders.length})</h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING_VERIFICATION">Pending UPI Verification</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="PACKED">Packed</option>
              <option value="SHIPPED">Shipped</option>
              <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
              <option value="DELIVERED">Delivered</option>
              <option value="RETURN_REQUESTED">Return Requested</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="border border-slate-200 rounded-xl bg-slate-50 p-10 text-center text-sm text-slate-500">
              No orders in this status view.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((o) => (
                <div key={o.id} className="border border-slate-200 rounded-xl bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-600">
                      <span className="font-mono font-bold text-sm text-slate-900 mr-2">
                        {o.order_number}
                      </span>
                      <span>
                        {o.customer_name} · {o.customer_phone} · {o.payment_method} ({o.payment_status})
                      </span>
                      {o.upi_utr && (
                        <span className="ml-2 font-mono font-semibold text-blue-700">
                          UTR: {o.upi_utr}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-blue-700">
                        {formatOrderStatus(o.status)}
                      </span>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatINR(o.total_amount)}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">Items: </span>
                    {o.items.map((i) => `${i.product_name} × ${i.quantity}`).join(", ")}
                    <span className="mx-2">·</span>
                    <span className="font-semibold text-slate-800">Ship to: </span>
                    {o.shipping_address}
                  </div>

                  {/* UPI Payment Verification Controls */}
                  {o.status === "PENDING_VERIFICATION" && (
                    <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
                      <span className="text-xs font-semibold text-amber-900 mr-2">
                        Verify UPI UTR ({o.upi_utr}):
                      </span>
                      <button
                        type="button"
                        onClick={() => handleVerifyUpi(o.id, "APPROVE")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve &amp; Confirm Order
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerifyUpi(o.id, "REJECT")}
                        className="px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Reject Payment
                      </button>
                    </div>
                  )}

                  {/* Return Request Controls */}
                  {o.status === "RETURN_REQUESTED" && (
                    <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-blue-50 border border-blue-200">
                      <span className="text-xs font-semibold text-blue-900 mr-2">
                        Return Reason: {o.return_reason}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleReturnDecision(o.id, "APPROVE")}
                        className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Approve &amp; Restock
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReturnDecision(o.id, "REFUND")}
                        className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Mark Refunded
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReturnDecision(o.id, "REJECT")}
                        className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  )}

                  {/* Tracking Status Advance Controls */}
                  {!["PENDING_PAYMENT", "PENDING_VERIFICATION", "CANCELLED", "RETURNED"].includes(
                    o.status
                  ) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={trackingNoteMap[o.id] || ""}
                        onChange={(e) =>
                          setTrackingNoteMap((prev) => ({ ...prev, [o.id]: e.target.value }))
                        }
                        placeholder="Optional courier / tracking note..."
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                      <select
                        value={o.status}
                        onChange={(e) => handleOrderStatusUpdate(o.id, e.target.value)}
                        className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                      >
                        {ORDER_STATUS_FLOW.map((st) => (
                          <option key={st} value={st}>
                            Set: {formatOrderStatus(st)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CUSTOMERS TAB */}
      {tab === "customers" && (
        <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4 text-right">Orders</th>
                <th className="py-3 px-4 text-right">Total Spend</th>
                <th className="py-3 px-4">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    No registered customers yet.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 text-slate-600">{c.email}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{c.phone}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.order_count}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatINR(c.total_spent)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {formatDateTime(c.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* REPORTS TAB */}
      {tab === "reports" && report && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Inventory &amp; Sales Analytics</h2>
            <button
              type="button"
              onClick={exportSalesCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Sales CSV
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="border border-slate-200 rounded-xl bg-white p-5">
              <p className="text-xs text-slate-500">Confirmed Revenue</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatINR(report.salesSummary.total_revenue)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl bg-white p-5">
              <p className="text-xs text-slate-500">Total Orders</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {report.salesSummary.total_orders}
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl bg-white p-5">
              <p className="text-xs text-slate-500">Avg. Order Value</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatINR(report.salesSummary.average_order_value)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl bg-white p-5">
              <p className="text-xs text-slate-500">Inventory Asset Value</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatINR(report.inventoryStats.inventory_value)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-slate-200 rounded-xl bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Sales by Category</h3>
              {report.salesByCategory.length === 0 ? (
                <p className="text-xs text-slate-500">No completed sales recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {report.salesByCategory.map((cat) => (
                    <div key={cat.category} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{cat.category}</p>
                        <p className="text-xs text-slate-500 tabular-nums">{cat.units_sold} units sold</p>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {formatINR(cat.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-slate-200 rounded-xl bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Low Stock Alerts (5 or fewer remaining)
              </h3>
              {report.lowStockProducts.length === 0 ? (
                <p className="text-xs text-slate-500">All active products have healthy stock levels.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {report.lowStockProducts.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500">{item.category}</p>
                      </div>
                      <span className="font-mono font-bold text-red-600 tabular-nums">
                        {item.stock} left
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUPPORT TAB */}
      {tab === "support" && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Customer Support Inbox ({tickets.length})</h2>
          {tickets.length === 0 ? (
            <div className="border border-slate-200 rounded-xl bg-slate-50 p-10 text-center text-sm text-slate-500">
              No customer support tickets submitted yet.
            </div>
          ) : (
            <div className="space-y-4">
              {tickets.map((t) => (
                <div key={t.id} className="border border-slate-200 rounded-xl bg-white p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-blue-700">
                      {t.category} · {t.status}
                    </span>
                    <span className="text-slate-500">
                      {t.customer_name} ({t.customer_email}) · {formatDateTime(t.created_at)}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{t.subject}</h3>
                  <p className="text-xs text-slate-700">{t.message}</p>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <input
                      type="text"
                      value={ticketReplyMap[t.id] ?? (t.admin_reply || "")}
                      onChange={(e) =>
                        setTicketReplyMap((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder="Write a reply to the customer..."
                      className="flex-1 min-w-[220px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleResolveTicket(t.id, "RESOLVED")}
                      className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                    >
                      Reply &amp; Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
