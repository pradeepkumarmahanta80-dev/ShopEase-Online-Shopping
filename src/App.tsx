import { useCallback, useEffect, useMemo, useState } from "react";
import { Menu, ShoppingBag, X } from "lucide-react";
import { AccountView } from "./components/AccountView";
import { AdminDashboard } from "./components/AdminDashboard";
import { CartDrawer } from "./components/CartDrawer";
import { CheckoutModal } from "./components/CheckoutModal";
import { OrdersView } from "./components/OrdersView";
import { ProductDetailModal } from "./components/ProductDetailModal";
import { StorefrontView } from "./components/StorefrontView";
import { SupportLegalView } from "./components/SupportLegalView";
import { WishlistView } from "./components/WishlistView";
import { apiRequest, setAuthToken } from "./lib/api";
import type {
  Address,
  CartSummary,
  NotificationItem,
  Order,
  Product,
  User,
} from "./types";

type ActiveView = "shop" | "wishlist" | "orders" | "account" | "admin" | "support" | "privacy" | "terms";

const EMPTY_CART: CartSummary = {
  items: [],
  subtotal: 0,
  totalSavings: 0,
  deliveryFee: 0,
  grandTotal: 0,
};

export default function App() {
  const [view, setView] = useState<ActiveView>("shop");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth & User State (Bearer token stored strictly in React memory)
  const [user, setUser] = useState<User | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);

  // Catalog State
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>(["All"]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("featured");
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Shopping State
  const [cart, setCart] = useState<CartSummary>(EMPTY_CART);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Interactive Overlays
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [buyNowItem, setBuyNowItem] = useState<{ product: Product; quantity: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const fetchCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (selectedCategory !== "All") params.set("category", selectedCategory);
      if (sortBy) params.set("sort", sortBy);

      const res = await apiRequest<{ products: Product[]; categories: string[] }>(
        `/products?${params.toString()}`
      );
      setProducts(res.products);
      setCategories(res.categories);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : "Failed to load catalog");
    } finally {
      setCatalogLoading(false);
    }
  }, [searchQuery, selectedCategory, sortBy]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCatalog();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchCatalog]);

  const fetchUserScopedData = useCallback(async () => {
    if (!user) return;
    try {
      const [cartData, wishlistData, addressesData, ordersData, notifData] = await Promise.all([
        apiRequest<CartSummary>("/cart"),
        apiRequest<Product[]>("/wishlist"),
        apiRequest<Address[]>("/addresses"),
        apiRequest<Order[]>("/orders"),
        apiRequest<NotificationItem[]>("/notifications"),
      ]);
      setCart(cartData);
      setWishlist(wishlistData);
      setAddresses(addressesData);
      setOrders(ordersData);
      setNotifications(notifData);
    } catch {
      // ignore background fetch error if token expired
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchUserScopedData();
    } else {
      setCart(EMPTY_CART);
      setWishlist([]);
      setAddresses([]);
      setOrders([]);
      setNotifications([]);
    }
  }, [user, fetchUserScopedData]);

  // Poll live order updates & delivery notifications when signed in
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      apiRequest<Order[]>("/orders").then(setOrders).catch(() => {});
      apiRequest<NotificationItem[]>("/notifications").then(setNotifications).catch(() => {});
    }, 15000);
    return () => clearInterval(interval);
  }, [user]);

  const handleAuthSuccess = (token: string, authedUser: User) => {
    setAuthToken(token);
    setUser(authedUser);
    showToast(`Signed in as ${authedUser.name}`);
    if (authedUser.role === "ADMIN" && view === "admin") {
      return;
    }
    if (view === "account") {
      setView("shop");
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setView("shop");
    showToast("You have been logged out.");
  };

  const handleRefreshUser = async () => {
    if (!user) return;
    const updated = await apiRequest<User>("/auth/me");
    setUser(updated);
  };

  const handleRefreshAddresses = async () => {
    if (!user) return;
    const rows = await apiRequest<Address[]>("/addresses");
    setAddresses(rows);
  };

  const handleRefreshOrders = async () => {
    if (!user) return;
    const [ords, notifs] = await Promise.all([
      apiRequest<Order[]>("/orders"),
      apiRequest<NotificationItem[]>("/notifications"),
    ]);
    setOrders(ords);
    setNotifications(notifs);
  };

  const handleMarkNotificationsRead = async () => {
    if (!user) return;
    await apiRequest("/notifications/read", { method: "POST" });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  const requireCustomerAuth = () => {
    setActiveProductId(null);
    setCartDrawerOpen(false);
    setView("account");
    showToast("Please sign in or create an account to continue.");
  };

  const handleAddToCart = async (product: Product, quantity = 1) => {
    if (!user) {
      requireCustomerAuth();
      return;
    }
    try {
      const updatedCart = await apiRequest<CartSummary>("/cart", {
        method: "POST",
        body: JSON.stringify({ productId: product.id, quantity }),
      });
      setCart(updatedCart);
      showToast(`Added ${product.name} to Bag`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not add to bag");
    }
  };

  const handleUpdateCartQuantity = async (productId: string, quantity: number) => {
    try {
      const updated = await apiRequest<CartSummary>(`/cart/${productId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      });
      setCart(updated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update quantity");
    }
  };

  const handleRemoveCartItem = async (productId: string) => {
    const updated = await apiRequest<CartSummary>(`/cart/${productId}`, {
      method: "DELETE",
    });
    setCart(updated);
  };

  const handleToggleWishlist = async (productId: string) => {
    if (!user) {
      requireCustomerAuth();
      return;
    }
    try {
      const res = await apiRequest<{ wishlisted: boolean }>("/wishlist/toggle", {
        method: "POST",
        body: JSON.stringify({ productId }),
      });
      const updated = await apiRequest<Product[]>("/wishlist");
      setWishlist(updated);
      showToast(res.wishlisted ? "Saved to Wishlist" : "Removed from Wishlist");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update wishlist");
    }
  };

  const handleBuyNow = (product: Product, quantity: number) => {
    if (!user) {
      requireCustomerAuth();
      return;
    }
    setActiveProductId(null);
    setBuyNowItem({ product, quantity });
    setCheckoutOpen(true);
  };

  const handleOpenCartCheckout = () => {
    if (!user) {
      requireCustomerAuth();
      return;
    }
    setCartDrawerOpen(false);
    setBuyNowItem(null);
    setCheckoutOpen(true);
  };

  const handleOrderCompleted = async () => {
    await Promise.all([fetchCatalog(), fetchUserScopedData()]);
  };

  const wishlistIds = useMemo(() => new Set(wishlist.map((p) => p.id)), [wishlist]);
  const totalBagCount = useMemo(
    () => cart.items.reduce((sum, item) => sum + item.quantity, 0),
    [cart.items]
  );

  const navigate = (next: ActiveView) => {
    setView(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Top Bar Contract: Brand wordmark — 5 nav links — 1 primary action */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate("shop")}
            className="text-xl font-bold tracking-tight text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ShopEase
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => navigate("shop")}
              className={`whitespace-nowrap shrink-0 hover:text-blue-700 transition-colors cursor-pointer ${
                view === "shop" ? "text-blue-700 font-semibold underline underline-offset-8 decoration-2" : ""
              }`}
            >
              Shop
            </button>
            <button
              type="button"
              onClick={() => navigate("wishlist")}
              className={`whitespace-nowrap shrink-0 hover:text-blue-700 transition-colors cursor-pointer ${
                view === "wishlist" ? "text-blue-700 font-semibold underline underline-offset-8 decoration-2" : ""
              }`}
            >
              Wishlist
            </button>
            <button
              type="button"
              onClick={() => navigate("orders")}
              className={`whitespace-nowrap shrink-0 hover:text-blue-700 transition-colors cursor-pointer ${
                view === "orders" ? "text-blue-700 font-semibold underline underline-offset-8 decoration-2" : ""
              }`}
            >
              Orders
            </button>
            <button
              type="button"
              onClick={() => navigate("account")}
              className={`whitespace-nowrap shrink-0 hover:text-blue-700 transition-colors cursor-pointer ${
                view === "account" ? "text-blue-700 font-semibold underline underline-offset-8 decoration-2" : ""
              }`}
            >
              {user ? "Account" : "Sign In"}
            </button>
            <button
              type="button"
              onClick={() => navigate("admin")}
              className={`whitespace-nowrap shrink-0 hover:text-blue-700 transition-colors cursor-pointer ${
                view === "admin" ? "text-blue-700 font-semibold underline underline-offset-8 decoration-2" : ""
              }`}
            >
              Admin
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              Bag ({totalBagCount})
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="md:hidden w-10 h-10 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1">
            {(
              [
                ["shop", "Shop"],
                ["wishlist", "Wishlist"],
                ["orders", "Orders"],
                ["account", user ? "Account" : "Sign In"],
                ["support", "Support"],
                ["admin", "Admin"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => navigate(key)}
                className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  view === key ? "bg-blue-50 text-blue-700 font-semibold" : "text-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {view === "shop" && (
          <StorefrontView
            products={products}
            categories={categories}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            onSortChange={setSortBy}
            wishlistIds={wishlistIds}
            loading={catalogLoading}
            error={catalogError}
            onRetry={fetchCatalog}
            onOpenProduct={(p) => setActiveProductId(p.id)}
            onAddToCart={(p) => handleAddToCart(p, 1)}
            onToggleWishlist={handleToggleWishlist}
          />
        )}

        {view === "wishlist" && (
          <WishlistView
            user={user}
            items={wishlist}
            onRequireAuth={() => navigate("account")}
            onOpenProduct={(p) => setActiveProductId(p.id)}
            onAddToCart={(p) => handleAddToCart(p, 1)}
            onRemoveFromWishlist={handleToggleWishlist}
            onBrowseShop={() => navigate("shop")}
          />
        )}

        {view === "orders" && (
          <OrdersView
            user={user}
            orders={orders}
            notifications={notifications}
            onRequireAuth={() => navigate("account")}
            onRefreshOrders={handleRefreshOrders}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onBrowseShop={() => navigate("shop")}
          />
        )}

        {view === "account" && (
          <AccountView
            user={user}
            addresses={addresses}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
            onRefreshUser={handleRefreshUser}
            onRefreshAddresses={handleRefreshAddresses}
          />
        )}

        {view === "admin" && (
          <AdminDashboard
            user={user}
            onAuthSuccess={handleAuthSuccess}
            onCatalogUpdated={fetchCatalog}
          />
        )}

        {(view === "support" || view === "privacy" || view === "terms") && (
          <SupportLegalView
            user={user}
            initialTab={view}
            onRequireAuth={() => navigate("account")}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <p className="font-medium text-slate-700">
            © 2026 ShopEase Retail. Curated everyday hardware &amp; essentials.
          </p>
          <div className="flex flex-wrap items-center gap-6 font-medium">
            <button
              type="button"
              onClick={() => navigate("support")}
              className="hover:text-blue-700 cursor-pointer"
            >
              Customer Support
            </button>
            <button
              type="button"
              onClick={() => navigate("privacy")}
              className="hover:text-blue-700 cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => navigate("terms")}
              className="hover:text-blue-700 cursor-pointer"
            >
              Terms of Service
            </button>
          </div>
        </div>
      </footer>

      {/* Overlays */}
      <ProductDetailModal
        productId={activeProductId}
        user={user}
        wishlistIds={wishlistIds}
        onClose={() => setActiveProductId(null)}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        onToggleWishlist={handleToggleWishlist}
        onRequireAuth={requireCustomerAuth}
        onReviewPosted={fetchCatalog}
      />

      <CartDrawer
        open={cartDrawerOpen}
        cart={cart}
        onClose={() => setCartDrawerOpen(false)}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onCheckout={handleOpenCartCheckout}
      />

      <CheckoutModal
        open={checkoutOpen}
        user={user}
        cart={cart}
        buyNowProduct={buyNowItem}
        addresses={addresses}
        onClose={() => {
          setCheckoutOpen(false);
          setBuyNowItem(null);
        }}
        onOrderCompleted={handleOrderCompleted}
        onNavigateToOrders={() => navigate("orders")}
      />

      {/* Action Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-lg shadow-lg border border-slate-700"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
