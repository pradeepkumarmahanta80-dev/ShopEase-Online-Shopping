import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { formatINR } from "../lib/api";
import type { Product, User } from "../types";
import { ProductArtwork } from "./ProductArtwork";

interface WishlistViewProps {
  user: User | null;
  items: Product[];
  onRequireAuth: () => void;
  onOpenProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onRemoveFromWishlist: (productId: string) => void;
  onBrowseShop: () => void;
}

export function WishlistView({
  user,
  items,
  onRequireAuth,
  onOpenProduct,
  onAddToCart,
  onRemoveFromWishlist,
  onBrowseShop,
}: WishlistViewProps) {
  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
          <Heart className="w-6 h-6" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">Sign in to view your Wishlist</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Save products across devices and track price drops when you are signed into your ShopEase account.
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="border-b border-slate-200 pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Saved Wishlist</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {items.length} {items.length === 1 ? "item" : "items"} saved for later
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="border border-slate-200 rounded-xl p-12 text-center bg-slate-50 space-y-3">
          <p className="text-base font-semibold text-slate-900">Your wishlist is empty</p>
          <p className="text-sm text-slate-500">Tap the heart icon on any product card to save it here.</p>
          <button
            type="button"
            onClick={onBrowseShop}
            className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
          >
            Browse Products
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((product) => (
            <div
              key={product.id}
              className="border border-slate-200 rounded-xl bg-white overflow-hidden flex flex-col justify-between"
            >
              <div>
                <button
                  type="button"
                  onClick={() => onOpenProduct(product)}
                  className="aspect-[4/3] w-full bg-slate-50 block cursor-pointer"
                >
                  <ProductArtwork src={product.image_url} alt={product.name} />
                </button>
                <div className="p-5 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                    {product.category}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product)}
                    className="text-base font-semibold text-slate-900 hover:text-blue-700 text-left cursor-pointer line-clamp-1"
                  >
                    {product.name}
                  </button>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-lg font-bold text-slate-900">
                      {formatINR(product.selling_price)}
                    </span>
                    {product.discount_percent > 0 && (
                      <span className="text-xs text-slate-400 line-through">
                        {formatINR(product.mrp)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5 flex items-center gap-2">
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => onAddToCart(product)}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {product.stock > 0 ? "Move to Bag" : "Out of Stock"}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveFromWishlist(product.id)}
                  aria-label="Remove from wishlist"
                  className="w-10 h-10 rounded-lg border border-slate-300 text-slate-500 hover:text-red-600 hover:border-red-300 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
