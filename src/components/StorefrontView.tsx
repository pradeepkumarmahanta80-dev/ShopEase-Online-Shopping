import { ArrowRight, Heart, Search, ShoppingBag, Star } from "lucide-react";
import { useRef } from "react";
import { formatINR } from "../lib/api";
import type { Product } from "../types";
import { ProductArtwork } from "./ProductArtwork";

interface StorefrontViewProps {
  products: Product[];
  categories: string[];
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  wishlistIds: Set<string>;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
}

export function StorefrontView({
  products,
  categories,
  selectedCategory,
  onCategoryChange,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  wishlistIds,
  loading,
  error,
  onRetry,
  onOpenProduct,
  onAddToCart,
  onToggleWishlist,
}: StorefrontViewProps) {
  const catalogRef = useRef<HTMLElement>(null);

  const scrollToCatalog = () => {
    catalogRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 items-stretch">
          <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-between bg-gradient-to-br from-white via-white to-blue-50/70">
            <div className="space-y-5">
              <p className="text-xs font-semibold tracking-wider uppercase text-blue-700">
                Everyday Tech &amp; Essentials
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
                Thoughtful hardware and carry for daily life.
              </h1>
              <p className="text-base text-slate-600 max-w-lg leading-relaxed">
                Explore curated electronics, commuter bags, footwear, and homeware backed by transparent pricing, live order tracking, and flexible checkout.
              </p>
            </div>

            <div className="pt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={scrollToCatalog}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Explore Catalog
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onCategoryChange("Audio & Tech");
                  scrollToCatalog();
                }}
                className="inline-flex items-center px-5 py-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:border-blue-600 hover:text-blue-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Shop Audio &amp; Tech
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 min-h-[260px] lg:min-h-[420px] bg-slate-100">
            <img
              src="/src/assets/images/hero_shopease_showcase_1795836441596.jpg"
              alt="ShopEase curated electronics, smartwatch, and everyday carry collection"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* 4-Column Store Guarantees Strip */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4 border border-slate-200 rounded-xl bg-white p-5">
          <div>
            <p className="text-sm font-semibold text-slate-900">Free Express Delivery</p>
            <p className="text-xs text-slate-500 mt-0.5">Complimentary shipping on orders ₹999+</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Verified Payments</p>
            <p className="text-xs text-slate-500 mt-0.5">UPI, Cash on Delivery &amp; Razorpay Gateway</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Live Shipment Tracking</p>
            <p className="text-xs text-slate-500 mt-0.5">Real-time dispatch &amp; delivery updates</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Easy Returns</p>
            <p className="text-xs text-slate-500 mt-0.5">7-day hassle-free cancellation &amp; returns</p>
          </div>
        </div>
      </section>

      {/* Catalog Search, Category Tabs & Product Grid */}
      <section ref={catalogRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Featured Collection</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {products.length} {products.length === 1 ? "product" : "products"} available
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative min-w-[260px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search products or categories..."
                aria-label="Search products"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              aria-label="Sort products"
              className="px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="discount">Highest Discount</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(cat)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Listing Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="aspect-[4/3] bg-slate-100" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 bg-slate-100 rounded" />
                  <div className="h-5 w-3/4 bg-slate-100 rounded" />
                  <div className="h-4 w-1/2 bg-slate-100 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="border border-red-200 bg-red-50 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-red-800">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              Try Again
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="border border-slate-200 bg-slate-50 rounded-xl p-12 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">No products match your filter</p>
            <p className="text-sm text-slate-500">
              Try clearing your search term or switching back to all categories.
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                onCategoryChange("All");
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product) => {
              const wishlisted = wishlistIds.has(product.id);
              const outOfStock = product.stock <= 0;
              return (
                <article
                  key={product.id}
                  className="group border border-slate-200 rounded-xl bg-white overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:border-blue-200"
                >
                  <div>
                    <div className="relative aspect-[4/3] bg-slate-50 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product)}
                        className="w-full h-full block cursor-pointer text-left"
                      >
                        <ProductArtwork
                          src={product.image_url}
                          alt={product.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleWishlist(product.id)}
                        aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
                        className={`absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                          wishlisted
                            ? "bg-blue-600 border-blue-600 text-white"
                            : "bg-white/95 border-slate-200 text-slate-600 hover:text-blue-600"
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${wishlisted ? "fill-current" : ""}`} />
                      </button>
                    </div>

                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-semibold uppercase tracking-wider text-blue-700">
                          {product.category}
                        </span>
                        <span className="tabular-nums">
                          {outOfStock
                            ? "Out of stock"
                            : product.stock <= 5
                              ? `Only ${product.stock} left`
                              : "In stock"}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenProduct(product)}
                        className="text-left block w-full cursor-pointer"
                      >
                        <h3 className="text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-1">
                          {product.name}
                        </h3>
                      </button>

                      <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                        <span className="font-semibold text-slate-900">
                          {product.average_rating > 0 ? product.average_rating.toFixed(1) : "New"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {product.review_count} {product.review_count === 1 ? "review" : "reviews"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3 border-t border-slate-100 mt-2">
                    <div className="tabular-nums">
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-bold text-slate-900">
                          {formatINR(product.selling_price)}
                        </span>
                        {product.discount_percent > 0 && (
                          <span className="text-xs text-slate-400 line-through">
                            {formatINR(product.mrp)}
                          </span>
                        )}
                      </div>
                      {product.discount_percent > 0 && (
                        <p className="text-xs font-semibold text-emerald-700">
                          Save {product.discount_percent}%
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => onAddToCart(product)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        outOfStock
                          ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                          : "bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                      }`}
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      {outOfStock ? "Sold Out" : "Add to Bag"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
