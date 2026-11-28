"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

interface Toast {
  id: string;
  type: "success" | "error" | "info";
  message: string;
  leaving?: boolean;
}

interface ToastContextType {
  showToast: (message: string, type?: "success" | "error" | "info") => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const EXIT_MS = 250; // matches toastOut animation duration

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Mark the toast as leaving so it can fade/slide out smoothly, then remove it.
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, EXIT_MS);
  }, []);

  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev, { id, type, message }]);

      setTimeout(() => dismissToast(id), 4000);
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Top-right notification stack, pinned to the very top edge so it
          sits OVER the sticky header (a higher z than the nav) rather than
          being pushed down under it. Each card: type icon, readable message,
          and a comfortably tappable X that dismisses it with the exit
          animation. */}
      <div
        className="fixed right-4 z-[9999] flex w-[calc(100vw-2rem)] max-w-sm flex-col items-stretch gap-2 pointer-events-none sm:w-auto sm:items-end"
        style={{ top: "calc(0.75rem + env(safe-area-inset-top, 0px))" }}
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            // Tapping anywhere on the card dismisses it — so even if the X
            // is missed on a phone, the notification can't get "stuck".
            onClick={() => dismissToast(toast.id)}
            className={`pointer-events-auto cursor-pointer flex items-start gap-2.5 w-full bg-[#495464] text-[#F4F4F2] px-3.5 py-3 shadow-xl border border-[#BBBFCA]/30 select-none ${
              toast.leaving ? "animate-toast-out" : "animate-toast-in"
            }`}
          >
            <div className="mt-0.5 flex-shrink-0">
              {toast.type === "success" && <CheckCircle2 className="w-4 h-4 text-[#BBBFCA]" />}
              {toast.type === "error" && <AlertCircle className="w-4 h-4 text-red-400" />}
              {toast.type === "info" && <AlertCircle className="w-4 h-4 text-[#BBBFCA]" />}
            </div>
            <p className="flex-1 min-w-0 text-xs leading-relaxed tracking-normal text-[#F4F4F2]">
              {toast.message}
            </p>
            {/* Comfortable 32px target; stopPropagation so the card-level
                tap doesn't double-fire the dismiss (it's idempotent, but
                cleaner this way). */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismissToast(toast.id);
              }}
              className="w-8 h-8 -m-1.5 shrink-0 flex items-center justify-center text-[#BBBFCA] hover:text-[#F4F4F2] active:bg-[#F4F4F2]/10 hover:bg-[#F4F4F2]/10 rounded transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
