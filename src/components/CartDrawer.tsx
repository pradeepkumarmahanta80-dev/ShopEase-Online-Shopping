import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { formatINR } from "../lib/api";
import type { CartSummary } from "../types";
import { ProductArtwork } from "./ProductArtwork";

interface CartDrawerProps {
  open: boolean;
  cart: CartSummary;
  onClose: () => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  cart,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-slate-200 shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Shopping Bag ({cart.items.reduce((sum, i) => sum + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {cart.items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-base font-semibold text-slate-900">Your shopping bag is empty</p>
              <p className="text-sm text-slate-500 max-w-xs">
                Add items from the catalog to calculate delivery fees and proceed to checkout.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            cart.items.map((item) => (
              <div
                key={item.product_id}
                className="flex gap-4 pb-4 border-b border-slate-100 last:border-none"
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                  <ProductArtwork src={item.image_url} alt={item.name} />
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 line-clamp-2">{item.name}</h3>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product_id)}
                      aria-label={`Remove ${item.name}`}
                      className="text-slate-400 hover:text-red-600 p-1 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-500">{item.category}</p>

                  <div className="flex items-center justify-between pt-1">
                    <div className="inline-flex items-center border border-slate-300 rounded-md">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.product_id, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.stock}
                        onClick={() => onUpdateQuantity(item.product_id, item.quantity + 1)}
                        aria-label="Increase quantity"
                        className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-right tabular-nums">
                      <span className="text-sm font-bold text-slate-900">
                        {formatINR(item.selling_price * item.quantity)}
                      </span>
                      {item.mrp > item.selling_price && (
                        <p className="text-xs text-slate-400 line-through">
                          {formatINR(item.mrp * item.quantity)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="border-t border-slate-200 p-6 bg-slate-50 space-y-4">
            <div className="space-y-2 text-sm tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-medium text-slate-900">{formatINR(cart.subtotal)}</span>
              </div>
              {cart.totalSavings > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Catalog Savings</span>
                  <span className="font-medium">-{formatINR(cart.totalSavings)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Delivery Fee</span>
                <span className="font-medium text-slate-900">
                  {cart.deliveryFee === 0 ? "Free" : formatINR(cart.deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total</span>
                <span>{formatINR(cart.grandTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3 px-5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
