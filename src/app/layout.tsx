import type { Metadata } from "next";
import "./globals.css";
import AuthProvider from "@/components/auth/AuthProvider";

export const metadata: Metadata = {
  title: "Velurian — Atelier Dashboard",
  description: "Executive control plane and inventory registry for Velurian.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full bg-[#0F1012] text-[#F3F4F6]">
      <body className="font-sans antialiased min-h-full flex flex-col selection:bg-[#E5E7EB] selection:text-[#0F1012]">
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
