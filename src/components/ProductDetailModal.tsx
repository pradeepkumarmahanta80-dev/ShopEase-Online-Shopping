import { useEffect, useState } from "react";
import { Heart, Minus, Plus, ShoppingBag, Star, X, Zap } from "lucide-react";
import { apiRequest, formatDateTime, formatINR } from "../lib/api";
import type { Product, ProductDetail, User } from "../types";
import { ProductArtwork } from "./ProductArtwork";

interface ProductDetailModalProps {
  productId: string | null;
  user: User | null;
  wishlistIds: Set<string>;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => Promise<void>;
  onBuyNow: (product: Product, quantity: number) => void;
  onToggleWishlist: (productId: string) => void;
  onRequireAuth: () => void;
  onReviewPosted: () => void;
}

export function ProductDetailModal({
  productId,
  user,
  wishlistIds,
  onClose,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onRequireAuth,
  onReviewPosted,
}: ProductDetailModalProps) {
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!productId) {
      setDetail(null);
      return;
    }
    setQuantity(1);
    setReviewError(null);
    setReviewSuccess(null);
    setLoading(true);
    setError(null);
    apiRequest<ProductDetail>(`/products/${productId}`)
      .then((res) => setDetail(res))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load product"))
      .finally(() => setLoading(false));
  }, [productId]);

  if (!productId) return null;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmittingReview(true);
    setReviewError(null);
    setReviewSuccess(null);
    try {
      await apiRequest(`/products/${productId}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating, comment }),
      });
      setComment("");
      setReviewSuccess("Your review has been published.");
      const updated = await apiRequest<ProductDetail>(`/products/${productId}`);
      setDetail(updated);
      onReviewPosted();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "Failed to post review");
    } finally {
      setSubmittingReview(false);
    }
  };

  const wishlisted = detail ? wishlistIds.has(detail.id) : false;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900 truncate">
            {detail ? detail.name : "Product Details"}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading product specifications...</div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-red-600">{error}</div>
        ) : detail ? (
          <div className="p-6 sm:p-8 space-y-10">
            {/* Top Split: Image + Contiguous Purchase Module */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              <div className="md:col-span-6 aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <ProductArtwork src={detail.image_url} alt={detail.name} />
              </div>

              <div className="md:col-span-6 space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                    {detail.category}
                  </p>
                  <h2 className="text-2xl font-bold text-slate-900 leading-snug">{detail.name}</h2>
                  <div className="flex items-center gap-2 text-sm text-slate-600 tabular-nums">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span className="font-semibold text-slate-900">
                      {detail.average_rating > 0 ? detail.average_rating.toFixed(1) : "No ratings yet"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {detail.review_count} {detail.review_count === 1 ? "review" : "reviews"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={detail.stock > 0 ? "text-emerald-700 font-medium" : "text-red-600 font-medium"}>
                      {detail.stock > 0 ? `${detail.stock} in stock` : "Out of stock"}
                    </span>
                  </div>
                </div>

                <div className="border-y border-slate-200 py-4 space-y-1 tabular-nums">
                  <div className="flex items-baseline gap-3">
                    <span className="text-3xl font-bold text-slate-900">
                      {formatINR(detail.selling_price)}
                    </span>
                    {detail.discount_percent > 0 && (
                      <>
                        <span className="text-base text-slate-400 line-through">
                          {formatINR(detail.mrp)}
                        </span>
                        <span className="text-sm font-semibold text-emerald-700">
                          {detail.discount_percent}% off
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Inclusive of all taxes · Free delivery on orders ₹999+
                  </p>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{detail.description}</p>

                {detail.specs && (
                  <p className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                    {detail.specs}
                  </p>
                )}

                {detail.stock > 0 && (
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-medium text-slate-700">Quantity</span>
                    <div className="inline-flex items-center border border-slate-300 rounded-lg bg-white">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="w-9 h-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-center text-sm font-semibold tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(detail.stock, 20, q + 1))}
                        aria-label="Increase quantity"
                        className="w-9 h-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={detail.stock <= 0}
                    onClick={() => onAddToCart(detail, quantity)}
                    className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer transition-colors"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Add to Bag
                  </button>

                  <button
                    type="button"
                    disabled={detail.stock <= 0}
                    onClick={() => onBuyNow(detail, quantity)}
                    className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer transition-colors"
                  >
                    <Zap className="w-4 h-4" />
                    Buy Now
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWishlist(detail.id)}
                    aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
                    className={`w-11 h-11 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                      wishlisted
                        ? "bg-blue-50 border-blue-600 text-blue-600"
                        : "border-slate-300 text-slate-600 hover:border-blue-600 hover:text-blue-600"
                    }`}
                  >
                    <Heart className={`w-5 h-5 ${wishlisted ? "fill-current" : ""}`} />
                  </button>
                </div>
              </div>
            </div>

            {/* Customer Reviews & Rating Form */}
            <div className="border-t border-slate-200 pt-8 grid grid-cols-1 md:grid-cols-12 gap-8">
              <div className="md:col-span-7 space-y-4">
                <h3 className="text-lg font-bold text-slate-900">
                  Customer Reviews ({detail.reviews.length})
                </h3>

                {detail.reviews.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No customer reviews yet. Share your experience after purchasing this product.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
                    {detail.reviews.map((rev) => (
                      <div key={rev.id} className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-semibold text-slate-900">{rev.author_name}</span>
                          <span>{formatDateTime(rev.created_at)}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= rev.rating
                                  ? "text-amber-500 fill-amber-500"
                                  : "text-slate-200"
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="md:col-span-5">
                <form
                  onSubmit={handleReviewSubmit}
                  className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-4"
                >
                  <h4 className="text-base font-bold text-slate-900">Write a Review</h4>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 block">Your Rating</label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setRating(num)}
                          aria-label={`Rate ${num} stars`}
                          className="p-1 cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 ${
                              num <= rating ? "text-amber-500 fill-amber-500" : "text-slate-300"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="review-comment" className="text-xs font-semibold text-slate-700 block">
                      Review
                    </label>
                    <textarea
                      id="review-comment"
                      rows={3}
                      required
                      minLength={5}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="How does it perform in daily use?"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  {reviewError && <p className="text-xs text-red-600 font-medium">{reviewError}</p>}
                  {reviewSuccess && <p className="text-xs text-emerald-700 font-medium">{reviewSuccess}</p>}

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full py-2.5 px-4 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                  >
                    {user
                      ? submittingReview
                        ? "Submitting..."
                        : "Submit Review"
                      : "Sign In to Review"}
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
