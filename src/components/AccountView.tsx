import { useState } from "react";
import { LogOut, MapPin, Pencil, Plus, Trash2, User as UserIcon } from "lucide-react";
import { apiRequest } from "../lib/api";
import type { Address, User } from "../types";

interface AccountViewProps {
  user: User | null;
  addresses: Address[];
  onAuthSuccess: (token: string, user: User) => void;
  onLogout: () => void;
  onRefreshUser: () => Promise<void>;
  onRefreshAddresses: () => Promise<void>;
}

export function AccountView({
  user,
  addresses,
  onAuthSuccess,
  onLogout,
  onRefreshUser,
  onRefreshAddresses,
}: AccountViewProps) {
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Profile update state
  const [profileName, setProfileName] = useState(user?.name || "");
  const [profilePhone, setProfilePhone] = useState(user?.phone || "");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Address form state
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrFullName, setAddrFullName] = useState("");
  const [addrPhone, setAddrPhone] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrCity, setAddrCity] = useState("");
  const [addrState, setAddrState] = useState("");
  const [addrPincode, setAddrPincode] = useState("");
  const [addrDefault, setAddrDefault] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);
  const [savingAddr, setSavingAddr] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const endpoint = authMode === "login" ? "/auth/login" : "/auth/register";
      const payload =
        authMode === "login" ? { email, password } : { name, email, phone, password };
      const resp = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setProfileName(resp.user.name);
      setProfilePhone(resp.user.phone);
      onAuthSuccess(resp.token, resp.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await apiRequest("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: profileName || user?.name,
          phone: profilePhone || user?.phone,
        }),
      });
      await onRefreshUser();
      setProfileMsg("Profile updated.");
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingProfile(false);
    }
  };

  const startNewAddress = () => {
    setEditingAddressId(null);
    setAddrLabel("Home");
    setAddrFullName(user?.name || "");
    setAddrPhone(user?.phone || "");
    setAddrStreet("");
    setAddrCity("");
    setAddrState("");
    setAddrPincode("");
    setAddrDefault(addresses.length === 0);
    setAddrError(null);
    setShowAddressForm(true);
  };

  const startEditAddress = (addr: Address) => {
    setEditingAddressId(addr.id);
    setAddrLabel(addr.label);
    setAddrFullName(addr.full_name);
    setAddrPhone(addr.phone);
    setAddrStreet(addr.street);
    setAddrCity(addr.city);
    setAddrState(addr.state);
    setAddrPincode(addr.pincode);
    setAddrDefault(addr.is_default === 1);
    setAddrError(null);
    setShowAddressForm(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddr(true);
    setAddrError(null);
    try {
      const body = JSON.stringify({
        label: addrLabel,
        full_name: addrFullName,
        phone: addrPhone,
        street: addrStreet,
        city: addrCity,
        state: addrState,
        pincode: addrPincode,
        is_default: addrDefault,
      });
      if (editingAddressId) {
        await apiRequest(`/addresses/${editingAddressId}`, { method: "PATCH", body });
      } else {
        await apiRequest("/addresses", { method: "POST", body });
      }
      setShowAddressForm(false);
      await onRefreshAddresses();
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : "Failed to save address");
    } finally {
      setSavingAddr(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    await apiRequest(`/addresses/${id}`, { method: "DELETE" });
    await onRefreshAddresses();
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="border border-slate-200 rounded-2xl bg-white p-7 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              ShopEase Customer Account
            </p>
            <h1 className="text-2xl font-bold text-slate-900">
              {authMode === "login" ? "Sign in to your account" : "Create your account"}
            </h1>
          </div>

          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                authMode === "login" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("register");
                setAuthError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                authMode === "register" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === "register" && (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">10-Digit Mobile Number</label>
                  <input
                    type="tel"
                    required
                    pattern="[6-9][0-9]{9}"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {authError && (
              <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 px-4 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {authLoading
                ? "Please wait..."
                : authMode === "login"
                  ? "Sign In"
                  : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{user.name}</h1>
            <p className="text-xs text-slate-500">
              {user.email} · {user.phone} · {user.role}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Log Out
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Profile Form */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleProfileSave}
            className="border border-slate-200 rounded-xl bg-white p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900">Profile Details</h2>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={profileName || user.name}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">10-Digit Mobile</label>
              <input
                type="tel"
                required
                pattern="[6-9][0-9]{9}"
                value={profilePhone || user.phone}
                onChange={(e) => setProfilePhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                disabled
                value={user.email}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-500"
              />
            </div>

            {profileMsg && <p className="text-xs font-medium text-blue-700">{profileMsg}</p>}

            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {savingProfile ? "Saving..." : "Save Profile"}
            </button>
          </form>
        </div>

        {/* Saved Addresses */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Saved Delivery Addresses</h2>
            <button
              type="button"
              onClick={startNewAddress}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Address
            </button>
          </div>

          {showAddressForm && (
            <form
              onSubmit={handleSaveAddress}
              className="border border-blue-200 rounded-xl bg-blue-50/40 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900">
                {editingAddressId ? "Edit Address" : "New Delivery Address"}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Label (Home, Work)"
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Recipient Name"
                  value={addrFullName}
                  onChange={(e) => setAddrFullName(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="tel"
                  required
                  pattern="[6-9][0-9]{9}"
                  placeholder="10-Digit Mobile"
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  pattern="[0-9]{6}"
                  placeholder="6-Digit PIN Code"
                  value={addrPincode}
                  onChange={(e) => setAddrPincode(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  minLength={5}
                  placeholder="Street / Flat / Building"
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="State"
                  value={addrState}
                  onChange={(e) => setAddrState(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addrDefault}
                  onChange={(e) => setAddrDefault(e.target.checked)}
                />
                Set as default delivery address
              </label>

              {addrError && <p className="text-xs text-red-600 font-medium">{addrError}</p>}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingAddr}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                >
                  {savingAddr ? "Saving..." : "Save Address"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddressForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {addresses.length === 0 ? (
            <div className="border border-slate-200 rounded-xl p-8 text-center bg-slate-50 text-sm text-slate-500">
              No saved addresses yet. Add a home or office address for faster checkout.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="border border-slate-200 rounded-xl bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700">
                        <MapPin className="w-3.5 h-3.5" />
                        {addr.label}
                        {addr.is_default === 1 ? " · Default" : ""}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{addr.full_name}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {addr.street}, {addr.city}, {addr.state} - {addr.pincode}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">Phone: {addr.phone}</p>
                  </div>

                  <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => startEditAddress(addr)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-blue-600 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
