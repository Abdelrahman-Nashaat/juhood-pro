"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="top-center"
      dir="rtl"
      richColors
      toastOptions={{
        style: { fontFamily: "var(--font-tajawal), sans-serif" },
      }}
    />
  );
}
