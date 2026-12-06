import React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useToast } from "@/context/ToastContext";

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-full max-w-sm px-4 sm:px-0">
      {toasts.map((toast) => {
        const styles =
          toast.variant === "success"
            ? "border-emerald-200 bg-white text-slate-900"
            : toast.variant === "error"
            ? "border-red-200 bg-white text-slate-900"
            : "border-sky-200 bg-white text-slate-900";
        const Icon =
          toast.variant === "success"
            ? CheckCircle2
            : toast.variant === "error"
            ? AlertCircle
            : Info;
        const iconColor =
          toast.variant === "success"
            ? "text-emerald-600"
            : toast.variant === "error"
            ? "text-red-600"
            : "text-hyundai-sky";

        return (
          <div
            key={toast.id}
            className={`flex items-start gap-3 rounded-xl border p-4 shadow-lg transition-all ${styles}`}
          >
            <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-slate-600 mt-0.5 break-words">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-slate-400 hover:text-slate-600"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
