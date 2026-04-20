import "./globals.css";
import type { Metadata } from "next";
import { Providers } from "../src/providers";
import { Toaster } from "../src/ui/toaster";

export const metadata: Metadata = {
  title: "MindVault",
  description: "Talk freely. Stay invisible. Get real help.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}

