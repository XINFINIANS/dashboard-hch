import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cris Bookkeeping – Pathway Tracker",
  description: "Monthly bookkeeping close checklist tracker",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
