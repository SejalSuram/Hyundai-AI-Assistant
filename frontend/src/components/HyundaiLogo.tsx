import React from "react";

interface HyundaiLogoProps {
  compact?: boolean;
  dark?: boolean;
}

export const HyundaiLogo: React.FC<HyundaiLogoProps> = ({ compact = false, dark = false }) => {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-hyundai-navy to-hyundai-sky text-white shadow-sm">
        <svg
          viewBox="0 0 36 22"
          fill="none"
          className="h-5 w-6"
          aria-hidden="true"
        >
          <ellipse
            cx="18"
            cy="11"
            rx="15.5"
            ry="8.5"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <path
            d="M11.5 16.2L15.2 5.8M24.5 5.8L20.8 16.2M13.3 11.2C16.2 10.6 19.8 11.4 22.7 10.8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <span
            className={`block text-sm font-bold tracking-tight ${
              dark ? "text-white" : "text-hyundai-navy"
            }`}
          >
            Hyundai AI Assistant
          </span>
          <span
            className={`block text-[11px] font-medium ${
              dark ? "text-sky-200" : "text-slate-500"
            }`}
          >
            RAG Automotive Consultant
          </span>
        </div>
      )}
    </div>
  );
};
