"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      richColors
      theme="dark"
      position="bottom-right"
      toastOptions={{
        style: {
          background: "rgba(10,10,18,0.92)",
          border: "1px solid rgba(255,255,255,0.12)",
          color: "#eef0ff",
        },
      }}
    />
  );
}

