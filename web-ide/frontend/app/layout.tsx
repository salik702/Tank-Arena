import type { Metadata, Viewport } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Tank Arena · 8086 Studio",
  description:
    "A local web IDE for the Battle Tank – Tank Arena 8086 game. Edit, assemble with EMU8086, and run the verified COM build in a browser-based v86 PC.",
};

export const viewport: Viewport = {
  themeColor: "#070a08",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
