import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DataCove",
  description: "Connect your data. Get a chatbot that actually knows it.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
