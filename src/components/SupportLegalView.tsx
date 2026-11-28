import { useEffect, useState } from "react";
import { FileText, HelpCircle, ShieldCheck } from "lucide-react";
import { apiRequest, formatDateTime } from "../lib/api";
import type { SupportTicket, User } from "../types";

interface SupportLegalViewProps {
  user: User | null;
  initialTab?: "support" | "privacy" | "terms";
  onRequireAuth: () => void;
}

export function SupportLegalView({
  user,
  initialTab = "support",
  onRequireAuth,
}: SupportLegalViewProps) {
  const [tab, setTab] = useState<"support" | "privacy" | "terms">(initialTab);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("Order Inquiry");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!user) {
      setTickets([]);
      return;
    }
    apiRequest<SupportTicket[]>("/support/tickets")
      .then(setTickets)
      .catch(() => {});
  }, [user]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const created = await apiRequest<SupportTicket>("/support/tickets", {
        method: "POST",
        body: JSON.stringify({ subject, category, message }),
      });
      setTickets((prev) => [created, ...prev]);
      setSubject("");
      setMessage("");
      setSuccess("Your support request has been logged. Our team will respond shortly.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit ticket");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer Support &amp; Policies</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Reach our support team or review ShopEase privacy and terms documentation.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab("support")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
              tab === "support" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Customer Support
          </button>
          <button
            type="button"
            onClick={() => setTab("privacy")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
              tab === "privacy" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setTab("terms")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
              tab === "terms" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Terms of Service
          </button>
        </div>
      </div>

      {tab === "support" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6">
            <form
              onSubmit={handleSubmitTicket}
              className="border border-slate-200 rounded-xl bg-white p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-slate-900">Submit a Support Request</h2>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Topic</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option>Order Inquiry</option>
                  <option>Payment &amp; Refund</option>
                  <option>Return &amp; Replacement</option>
                  <option>Account &amp; Delivery</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Subject</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your question"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Message</label>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Include your order number if applicable..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
              {success && <p className="text-xs text-emerald-700 font-medium">{success}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {user ? (submitting ? "Sending..." : "Submit Support Ticket") : "Sign In to Submit"}
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Your Support Tickets</h2>
            {!user ? (
              <div className="border border-slate-200 rounded-xl bg-slate-50 p-6 text-sm text-slate-600">
                Sign in to view past support tickets and agent responses.
              </div>
            ) : tickets.length === 0 ? (
              <div className="border border-slate-200 rounded-xl bg-slate-50 p-6 text-sm text-slate-500">
                No support tickets filed yet.
              </div>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div key={t.id} className="border border-slate-200 rounded-xl bg-white p-5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-blue-700">
                        {t.category} · {t.status}
                      </span>
                      <span className="text-slate-400">{formatDateTime(t.created_at)}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{t.subject}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{t.message}</p>
                    {t.admin_reply && (
                      <div className="mt-2 p-3 rounded-lg bg-blue-50/70 border border-blue-100 text-xs text-slate-800">
                        <span className="font-semibold text-blue-800">Support Response: </span>
                        {t.admin_reply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "privacy" && (
        <article className="border border-slate-200 rounded-xl bg-white p-8 space-y-5 text-sm text-slate-700 leading-relaxed max-w-3xl">
          <h2 className="text-xl font-bold text-slate-900">ShopEase Privacy Policy</h2>
          <p className="text-xs text-slate-500">Effective Date: November 2026</p>
          <p>
            ShopEase collects only the information necessary to authenticate your account, fulfill physical orders, verify payments, and send shipment tracking notifications.
          </p>
          <h3 className="text-base font-bold text-slate-900">1. Information We Collect</h3>
          <p>
            When you create an account or place an order, we store your name, email address, mobile phone number, saved delivery addresses, order history, and product reviews. Passwords are salted and hashed on the server using cryptographic key derivation; we never store plaintext passwords.
          </p>
          <h3 className="text-base font-bold text-slate-900">2. Payment Security</h3>
          <p>
            Online card and netbanking transactions are processed through Razorpay Checkout and verified cryptographically on our server via HMAC-SHA256 signatures. ShopEase does not store card numbers, CVV codes, or banking PINs on our servers.
          </p>
          <h3 className="text-base font-bold text-slate-900">3. Data Retention &amp; Control</h3>
          <p>
            You can edit your profile details and add or delete saved shipping addresses at any time from your Account view. For account deletion or data inquiries, submit a request through the Customer Support tab.
          </p>
        </article>
      )}

      {tab === "terms" && (
        <article className="border border-slate-200 rounded-xl bg-white p-8 space-y-5 text-sm text-slate-700 leading-relaxed max-w-3xl">
          <h2 className="text-xl font-bold text-slate-900">Terms &amp; Conditions of Sale</h2>
          <p className="text-xs text-slate-500">Last Updated: November 2026</p>
          <h3 className="text-base font-bold text-slate-900">1. Orders &amp; Pricing</h3>
          <p>
            All listed prices are in Indian Rupees (INR) inclusive of applicable taxes. Orders over ₹999 qualify for complimentary standard shipping; orders below ₹999 incur a flat ₹49 delivery fee.
          </p>
          <h3 className="text-base font-bold text-slate-900">2. Payments &amp; Verification</h3>
          <p>
            Cash on Delivery orders are confirmed immediately. UPI Direct orders require submission of a valid 10–24 character UTR reference and are dispatched once verified. Payment Gateway orders are confirmed only after cryptographic signature verification.
          </p>
          <h3 className="text-base font-bold text-slate-900">3. Cancellations &amp; 7-Day Returns</h3>
          <p>
            Orders may be cancelled prior to shipment directly from the Orders page, which automatically restores product inventory. Delivered items in unused condition with original packaging are eligible for return requests within 7 days of delivery.
          </p>
        </article>
      )}
    </div>
  );
}
