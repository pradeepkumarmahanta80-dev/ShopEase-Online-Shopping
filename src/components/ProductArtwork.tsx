import { useState } from "react";
import { Package } from "lucide-react";

interface ProductArtworkProps {
  src: string;
  alt: string;
  className?: string;
}

export function ProductArtwork({ src, alt, className = "w-full h-full object-cover" }: ProductArtworkProps) {
  const [failed, setFailed] = useState(false);

  if (src === "svg:wireless-dock") {
    return (
      <div className="w-full h-full bg-slate-50 flex items-center justify-center p-6">
        <svg viewBox="0 0 240 180" className="w-full h-full max-w-[200px]" aria-label={alt}>
          <defs>
            <linearGradient id="dockBase" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
          </defs>
          <ellipse cx="120" cy="148" rx="76" ry="12" fill="#e2e8f0" />
          <rect x="52" y="128" width="136" height="16" rx="8" fill="#0f172a" />
          <rect x="64" y="122" width="112" height="8" rx="4" fill="#334155" />
          <path d="M98 122 L112 58 L128 58 L142 122 Z" fill="#1e293b" />
          <rect x="86" y="34" width="68" height="44" rx="10" fill="url(#dockBase)" stroke="#93c5fd" strokeWidth="1.5" />
          <circle cx="120" cy="56" r="14" fill="none" stroke="#bfdbfe" strokeWidth="2.5" />
          <circle cx="120" cy="56" r="5" fill="#eff6ff" />
          <rect x="148" y="96" width="30" height="26" rx="6" fill="#1e293b" stroke="#64748b" strokeWidth="1.2" />
          <circle cx="163" cy="109" r="6" fill="#2563eb" />
        </svg>
      </div>
    );
  }

  if (src === "svg:insulated-flask") {
    return (
      <div className="w-full h-full bg-slate-50 flex items-center justify-center p-6">
        <svg viewBox="0 0 240 180" className="w-full h-full max-w-[200px]" aria-label={alt}>
          <defs>
            <linearGradient id="flaskBody" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1d4ed8" />
              <stop offset="55%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#1e40af" />
            </linearGradient>
          </defs>
          <ellipse cx="120" cy="154" rx="42" ry="9" fill="#e2e8f0" />
          <rect x="94" y="48" width="52" height="102" rx="14" fill="url(#flaskBody)" />
          <rect x="102" y="32" width="36" height="18" rx="4" fill="#cbd5e1" />
          <rect x="100" y="20" width="40" height="14" rx="5" fill="#0f172a" />
          <rect x="108" y="13" width="24" height="7" rx="3.5" fill="#334155" />
          <line x1="106" y1="74" x2="134" y2="74" stroke="#dbeafe" strokeWidth="1.5" strokeOpacity="0.5" />
          <text x="120" y="106" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="600" letterSpacing="2">
            KOVA
          </text>
        </svg>
      </div>
    );
  }

  if (failed || !src) {
    return (
      <div className="w-full h-full bg-slate-50 flex flex-col items-center justify-center p-4 text-slate-400">
        <Package className="w-8 h-8 mb-2 text-blue-500/70" />
        <span className="text-xs font-medium text-slate-500 text-center line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
